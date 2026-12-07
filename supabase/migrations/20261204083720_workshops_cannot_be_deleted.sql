-- Los talleres no se pueden borrar, ni desde la app ni desde la API (issue #6).
--
-- Las órdenes son documentos que el taller tiene que conservar (presupuestos aceptados,
-- trabajos entregados), y borrar el taller las borraría en cascada con todo su historial.
-- Por eso el rol `authenticated` deja de tener permiso de borrado sobre la tabla: cualquier
-- intento falla con 42501 (permiso denegado), también sobre el taller propio. `anon` ya no
-- tenía ningún permiso. La política de borrado deja de tener sentido y se elimina.
--
-- No cambia el `on delete cascade` de `owner_id → auth.users`: borrar un usuario de Auth solo
-- se puede hacer con la clave de servicio (no está expuesto en la API pública) y es lo que
-- usan las pruebas e2e para limpiar sus datos.

revoke delete on table public.workshops from authenticated;

drop policy "workshops_delete_own" on public.workshops;
