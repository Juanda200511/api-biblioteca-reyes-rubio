const express = require('express');
const serverless = require('serverless-http');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const router = express.Router();
app.use(express.json());

// Conexión a Supabase (las llaves vienen de las variables de entorno, nunca del código)
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const supabase = url && key ? createClient(url, key) : null;

function jsonError(res, status, error) {
  return res.status(status).json({ error });
}

function databaseRoute(handler) {
  return async (req, res, next) => {
    if (!supabase) {
      return jsonError(res, 500, 'Faltan SUPABASE_URL y SUPABASE_SECRET_KEY');
    }
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

function databaseError(res, error, foreignKey = {
  status: 400,
  message: 'La categoría o el autor indicado no existe',
}) {
  if (error.code === '23505') {
    return jsonError(res, 409, 'Ya existe un libro con ese ISBN');
  }
  if (error.code === '23503') {
    return jsonError(res, foreignKey.status, foreignKey.message);
  }
  if (error.code === 'PT404' || error.code === 'PT409') {
    return jsonError(res, Number(error.code.slice(2)), error.message);
  }
  console.error('Error de Supabase', error.code);
  return jsonError(res, 500, 'No se pudo completar la operación en la base de datos');
}

function isId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function parseId(value) {
  return typeof value === 'string' && /^[0-9]+$/.test(value) && isId(Number(value))
    ? Number(value)
    : null;
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

const bookFields = {
  titulo: nonEmptyString,
  isbn: nonEmptyString,
  anio_publicacion: (value) => (
    value === null || (Number.isInteger(value) && value >= 1000 && value <= 2100)
  ),
  ejemplares_disponibles: (value) => (
    Number.isInteger(value) && value >= 0 && value <= 2147483647
  ),
  categoria_id: isId,
  autor_id: isId,
};

function readBook(body, requiredFields = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    return { error: 'Envía un objeto JSON con los datos del libro' };
  }
  for (const field of requiredFields) {
    if (!Object.hasOwn(body, field)) {
      return { error: `Falta el campo ${field}` };
    }
  }
  const book = {};
  for (const [field, value] of Object.entries(body)) {
    if (!Object.hasOwn(bookFields, field)) {
      return { error: `Campo no permitido: ${field}` };
    }
    if (!bookFields[field](value)) {
      return { error: `Valor inválido para ${field}` };
    }
    book[field] = typeof value === 'string' ? value.trim() : value;
  }
  return { book };
}

function listTable(table) {
  return databaseRoute(async (req, res) => {
    const { data, error } = await supabase.from(table).select('*').order('id');
    if (error) return databaseError(res, error);
    return res.json(data);
  });
}

router.param('id', (req, res, next, id) => {
  req.resourceId = parseId(id);
  if (req.resourceId === null) {
    return jsonError(res, 400, 'El ID debe ser un entero positivo válido');
  }
  return next();
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok', base_de_datos_configurada: Boolean(supabase) });
});

router.get('/categorias', listTable('categorias'));
router.get('/autores', listTable('autores'));
router.get('/socios', listTable('socios'));

router.get('/libros', databaseRoute(async (req, res) => {
  let query = supabase.from('libros').select('*').order('id');
  if (Object.hasOwn(req.query, 'categoria_id')) {
    const categoryId = parseId(req.query.categoria_id);
    if (categoryId === null) {
      return jsonError(res, 400, 'categoria_id debe ser un entero positivo válido');
    }
    query = query.eq('categoria_id', categoryId);
  }
  const { data, error } = await query;
  if (error) return databaseError(res, error);
  return res.json(data);
}));

router.get('/libros/:id', databaseRoute(async (req, res) => {
  const { data, error } = await supabase.from('libros')
    .select('*').eq('id', req.resourceId).maybeSingle();
  if (error) return databaseError(res, error);
  if (!data) return jsonError(res, 404, 'Libro no encontrado');
  return res.json(data);
}));

router.post('/libros', databaseRoute(async (req, res) => {
  const { book, error: validationError } = readBook(req.body, [
    'titulo', 'isbn', 'categoria_id', 'autor_id',
  ]);
  if (validationError) return jsonError(res, 400, validationError);
  const { data, error } = await supabase.from('libros').insert(book).select('*').single();
  if (error) return databaseError(res, error);
  return res.status(201).json(data);
}));

router.put('/libros/:id', databaseRoute(async (req, res) => {
  const { book, error: validationError } = readBook(req.body);
  if (validationError) return jsonError(res, 400, validationError);
  const { data, error } = await supabase.from('libros')
    .update(book).eq('id', req.resourceId).select('*').maybeSingle();
  if (error) return databaseError(res, error);
  if (!data) return jsonError(res, 404, 'Libro no encontrado');
  return res.json(data);
}));

router.delete('/libros/:id', databaseRoute(async (req, res) => {
  const { data, error } = await supabase.from('libros')
    .delete().eq('id', req.resourceId).select('id').maybeSingle();
  if (error) {
    return databaseError(res, error, {
      status: 409,
      message: 'El libro tiene préstamos registrados y no se puede eliminar',
    });
  }
  if (!data) return jsonError(res, 404, 'Libro no encontrado');
  return res.json({ mensaje: 'Libro eliminado' });
}));

router.get('/prestamos', listTable('prestamos'));

router.post('/prestamos', databaseRoute(async (req, res) => {
  const { libro_id, socio_id } = req.body ?? {};
  if (!isId(libro_id) || !isId(socio_id) || Object.keys(req.body).length !== 2) {
    return jsonError(res, 400, 'Envía libro_id y socio_id como enteros positivos');
  }
  const { data, error } = await supabase.rpc('registrar_prestamo', {
    p_libro_id: libro_id,
    p_socio_id: socio_id,
  }).single();
  if (error) return databaseError(res, error);
  return res.status(201).json(data);
}));

router.put('/prestamos/:id/devolver', databaseRoute(async (req, res) => {
  const { data, error } = await supabase.rpc('devolver_prestamo', {
    p_prestamo_id: req.resourceId,
  }).single();
  if (error) return databaseError(res, error);
  return res.json(data);
}));

app.use('/api/', router);
app.use((req, res) => jsonError(res, 404, 'Ruta no encontrada'));
app.use((error, req, res, next) => {
  if (error.status >= 400 && error.status < 500) {
    return jsonError(res, 400, 'El cuerpo de la solicitud debe ser JSON válido');
  }
  console.error('Error al procesar la solicitud', error.name);
  return jsonError(res, 500, 'Error interno de la API');
});

exports.handler = serverless(app);
