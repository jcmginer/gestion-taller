-- El CIF/NIF del taller se valida en la base de datos igual que el de los clientes (issue #7).
--
-- Desde el issue #7 el taller edita su CIF/NIF en «Ajustes del taller» y sale en los
-- presupuestos y órdenes impresos. Hasta ahora la base de datos solo exigía 9 caracteres
-- alfanuméricos en mayúsculas (`workshops_tax_id_format`), así que por la API se podía guardar
-- un CIF con la letra o el dígito de control mal. Se sustituye por la misma regla que
-- `customers_tax_id_valid` (y que isValidSpanishTaxId en src/lib/customers.ts), que ya incluye
-- el formato: NIF, NIE o CIF normalizado y con su control correcto. Con null se acepta (opcional).
--
-- Antes de aplicarla en producción, comprobar que ningún taller la incumple (si devuelve filas,
-- corregir o vaciar esos CIF primero; si no, la migración falla y no cambia nada):
--
--   select id, name, tax_id
--   from public.workshops
--   where tax_id is not null and not public.is_valid_spanish_tax_id(tax_id);

alter table public.workshops
  drop constraint workshops_tax_id_format,
  add constraint workshops_tax_id_valid check (public.is_valid_spanish_tax_id(tax_id));

comment on column public.workshops.tax_id is
  'CIF/NIF del taller (opcional), normalizado: mayúsculas, sin espacios ni guiones, con control válido.';
