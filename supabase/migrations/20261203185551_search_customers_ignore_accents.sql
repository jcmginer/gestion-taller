-- Búsqueda de clientes sin distinguir tildes, diéresis ni mayúsculas (issue #13).
--
-- No se usa la extensión `unaccent`: su diccionario por defecto convierte la ñ en n, y en español
-- «Peña» y «Pena» son nombres distintos. Se usa `translate` con una lista cerrada de vocales
-- acentuadas: la ñ y la ç no están en la lista, así que se conservan.

-- Prepara un texto para compararlo en una búsqueda:
-- 1. normalize(NFC) junta en un solo carácter las letras que llegan descompuestas (e + tilde);
-- 2. lower() pasa a minúsculas (también Á, Ü o Ñ);
-- 3. translate() quita la tilde (aguda o grave) y la diéresis de las vocales.
create function public.fold_for_search(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select translate(lower(normalize(value, NFC)), 'áàéèíìïóòúùü', 'aaeeiiioouuu');
$$;

comment on function public.fold_for_search(text) is 'Texto en minúsculas y sin tildes ni diéresis (conserva la ñ) para comparar en búsquedas.';

revoke all on function public.fold_for_search(text) from public, anon;
grant execute on function public.fold_for_search(text) to authenticated;

-- Misma búsqueda que en la migración de clientes, pero comparando el nombre y el término ya
-- preparados con fold_for_search. Se mantiene security invoker (RLS se aplica) y el escape de
-- los comodines %, _ y \ (fold_for_search no los cambia).
create or replace function public.search_customers(name_term text default null, phone_digits text default null)
returns setof public.customers
language sql
stable
security invoker
set search_path = ''
as $$
  select c.*
  from public.customers as c
  where (nullif(btrim(name_term), '') is null and nullif(phone_digits, '') is null)
    or (
      nullif(btrim(name_term), '') is not null
      and public.fold_for_search(c.name) like
        '%' || replace(replace(replace(public.fold_for_search(btrim(name_term)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
    or (phone_digits ~ '^[0-9]+$' and c.phone like '%' || phone_digits || '%')
  order by lower(c.name), c.id;
$$;

comment on function public.search_customers(text, text) is 'Clientes del taller del usuario que coinciden por nombre (sin distinguir tildes, diéresis ni mayúsculas; la ñ cuenta) o por teléfono.';

revoke all on function public.search_customers(text, text) from public, anon;
grant execute on function public.search_customers(text, text) to authenticated;
