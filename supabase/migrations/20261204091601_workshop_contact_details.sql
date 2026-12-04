-- Datos de contacto del taller para el presupuesto imprimible (issue #7).
--
-- Dirección, teléfono y email, todos opcionales: salen en la cabecera del presupuesto y de la
-- orden de reparación si están rellenos. Se editan en «Ajustes del taller».
-- Las reglas son las mismas que valida src/lib/workshops.ts (y, para teléfono y email, las
-- mismas que los de `customers`): la base de datos no se fía del formulario.
-- No cambian los permisos ni las políticas: el dueño del taller ya puede leerlo y modificarlo.

alter table public.workshops
  add column address text
    constraint workshops_address_length check (char_length(btrim(address)) between 1 and 200),
  -- Teléfono español normalizado: 9 dígitos que empiezan por 6, 7, 8 o 9, sin prefijo ni separadores.
  add column phone text
    constraint workshops_phone_format check (phone ~ '^[6-9][0-9]{8}$'),
  add column email text
    constraint workshops_email_format check (
      char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    );

comment on column public.workshops.address is 'Dirección del taller (opcional), tal como sale en sus documentos.';
comment on column public.workshops.phone is 'Teléfono español normalizado (opcional): 9 dígitos, sin prefijo +34 ni separadores.';
comment on column public.workshops.email is 'Email de contacto del taller (opcional).';
