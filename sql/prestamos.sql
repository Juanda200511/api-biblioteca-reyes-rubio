-- Ejecuta este script cuando las tablas de schema.sql ya existan.
begin;

grant select on public.categorias, public.autores, public.socios to service_role;
grant select, insert, update, delete on public.libros to service_role;
grant select, insert, update on public.prestamos to service_role;

create or replace function public.registrar_prestamo(p_libro_id bigint, p_socio_id bigint)
returns public.prestamos
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nuevo_prestamo public.prestamos;
begin
  perform id from public.socios where id = p_socio_id;
  if not found then
    raise sqlstate 'PT404' using message = 'Socio no encontrado';
  end if;

  -- El UPDATE condiciona el descuento a que todavía exista un ejemplar.
  update public.libros
  set ejemplares_disponibles = ejemplares_disponibles - 1
  where id = p_libro_id and ejemplares_disponibles > 0;

  if not found then
    if exists (select 1 from public.libros where id = p_libro_id) then
      raise sqlstate 'PT409' using message = 'No hay ejemplares disponibles';
    end if;
    raise sqlstate 'PT404' using message = 'Libro no encontrado';
  end if;

  begin
    insert into public.prestamos (libro_id, socio_id)
    values (p_libro_id, p_socio_id)
    returning * into nuevo_prestamo;
  exception when foreign_key_violation then
    raise sqlstate 'PT404' using message = 'Socio no encontrado';
  end;

  return nuevo_prestamo;
end;
$$;

create or replace function public.devolver_prestamo(p_prestamo_id bigint)
returns public.prestamos
language plpgsql
security invoker
set search_path = ''
as $$
declare
  prestamo_devuelto public.prestamos;
begin
  -- Solo la primera devolución puede cambiar el estado y sumar un ejemplar.
  update public.prestamos
  set estado = 'devuelto', fecha_devolucion = current_date
  where id = p_prestamo_id and estado = 'activo'
  returning * into prestamo_devuelto;

  if not found then
    if exists (select 1 from public.prestamos where id = p_prestamo_id) then
      raise sqlstate 'PT409' using message = 'El préstamo ya fue devuelto';
    end if;
    raise sqlstate 'PT404' using message = 'Préstamo no encontrado';
  end if;

  update public.libros
  set ejemplares_disponibles = ejemplares_disponibles + 1
  where id = prestamo_devuelto.libro_id;

  return prestamo_devuelto;
end;
$$;

revoke execute on function public.registrar_prestamo(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.devolver_prestamo(bigint) from public, anon, authenticated;
grant execute on function public.registrar_prestamo(bigint, bigint) to service_role;
grant execute on function public.devolver_prestamo(bigint) to service_role;

notify pgrst, 'reload schema';
commit;
