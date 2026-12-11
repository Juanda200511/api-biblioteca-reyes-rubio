Api de Express<br>
Creación de Una api-Rest para prueba<br><br>
Integrantes:<br>
<strong>Carlos Daniel Rubio</strong><br>
<strong>Juan David Reyes</strong><br><br>
🌐1. Probar la API desde el navegador

1. Abre [Swagger de API Biblioteca](https://api-biblioteca-reyes-rubio.netlify.app/docs/).
2. Busca **GET `/libros`** y haz clic para desplegarlo.
3. Pulsa Try it out y deja vacío el campo `categoria_id` para ver todos los libros.
4. Pulsa Execute. En **Server response**, el código `200` indica que la consulta se completó. El listado aparece en **Response body**.

Registrar un préstamo de prueba

1. Ejecuta **GET `/libros`** y anota el `id` de un libro con ejemplares disponibles.
2. Ejecuta **GET `/socios`** y anota el `id` del socio de prueba.
3. Abre **POST `/prestamos`**, pulsa **Try it out** y coloca los dos IDs en el cuerpo de la solicitud. Si ambos IDs son `1`, el cuerpo queda así:

   ```json
   {
     "libro_id": 1,
     "socio_id": 1
   }
   ```

4. Pulsa **Execute**. El código `201` confirma que el préstamo se registró y se descontó un ejemplar. Guarda el `id` del préstamo que aparece en la respuesta.
5. Para devolver el libro, abre **PUT `/prestamos/{id}/devolver`** y escribe el `id` del préstamo. Pulsa **Execute**. El código `200` confirma la devolución y el ejemplar vuelve al inventario.

✍️ 2. Ejecutar el proyecto en tu computadora

Requisitos:Git, Node.js 22 o superior y un proyecto propio en Supabase.

1. Abre una terminal y ejecuta estos comandos:

   ```bash
   git clone https://github.com/Juanda200511/api-biblioteca-reyes-rubio.git
   cd api-biblioteca-reyes-rubio
   npm ci
   ```

2. En SQL Editor de tu proyecto de Supabase, ejecuta el contenido completo de `sql/schema.sql`. Esto crea las tablas y carga los datos de prueba.

3. En una consulta nueva, ejecuta el contenido completo de `sql/prestamos.sql`. Esto instala las funciones para registrar préstamos y devoluciones.

4. En la carpeta del proyecto, haz una copia de `.env.example` y llámala `.env`. Abre la copia y reemplaza los valores de ejemplo con la URL y la clave secreta de tu proyecto de Supabase:

   ```env
   SUPABASE_URL=https://tu-proyecto.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_tu_clave
   ```

   Mantén el archivo `.env` fuera de GitHub.

5. En la misma terminal, ejecuta este comando. Carga las variables de `.env` e inicia Netlify Dev:

   ```bash
   node --env-file=.env -e "require('node:child_process').execSync('npx --yes --package=netlify-cli netlify dev --functions netlify/functions', { stdio: 'inherit' })"
   ```

6. Deja la terminal abierta y entra a [Swagger local](http://localhost:8888/docs/). Ejecuta **GET `/libros`** y comprueba que aparezcan los libros de prueba.
