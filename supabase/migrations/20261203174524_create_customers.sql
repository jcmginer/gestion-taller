-- Clientes del taller. Cada cliente pertenece a un taller y solo lo ve su dueño (RLS).

-- NIF, NIE o CIF español con su letra o dígito de control.
-- Misma regla que src/lib/customers.ts (isValidSpanishTaxId): la base de datos no se fía del formulario.
-- Con null devuelve null, así que en un `check` el NIF vacío se acepta.
create function public.is_valid_spanish_tax_id(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  dni_letters constant text := 'TRWAGMYFPDXBNJZSQVHLCKE';
  cif_letters constant text := 'JABCDEFGHI';
  digits text;
  total integer := 0;
  doubled integer;
  control_digit integer;
  control text;
begin
  if value is null then
    return null;
  end if;

  -- DNI: 8 dígitos y letra.
  if value ~ '^[0-9]{8}[A-Z]$' then
    return substr(dni_letters, (left(value, 8)::integer % 23) + 1, 1) = right(value, 1);
  end if;

  -- NIE: X, Y o Z (que valen 0, 1 y 2), 7 dígitos y letra.
  if value ~ '^[XYZ][0-9]{7}[A-Z]$' then
    digits := translate(left(value, 1), 'XYZ', '012') || substr(value, 2, 7);
    return substr(dni_letters, (digits::integer % 23) + 1, 1) = right(value, 1);
  end if;

  -- CIF: letra de tipo de entidad, 7 dígitos y control (dígito o letra según el tipo).
  if value ~ '^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$' then
    digits := substr(value, 2, 7);
    for position in 1..7 loop
      if position % 2 = 0 then
        total := total + substr(digits, position, 1)::integer;
      else
        doubled := substr(digits, position, 1)::integer * 2;
        total := total + doubled / 10 + doubled % 10;
      end if;
    end loop;
    control_digit := (10 - total % 10) % 10;
    control := right(value, 1);
    if left(value, 1) in ('N', 'P', 'Q', 'R', 'S', 'W') then
      return control = substr(cif_letters, control_digit + 1, 1);
    end if;
    if left(value, 1) in ('A', 'B', 'E', 'H') then
      return control = control_digit::text;
    end if;
    return control = control_digit::text or control = substr(cif_letters, control_digit + 1, 1);
  end if;

  return false;
end;
$$;

comment on function public.is_valid_spanish_tax_id(text) is 'Valida un NIF, NIE o CIF español normalizado (mayúsculas, sin espacios ni guiones).';

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  name text not null
    constraint customers_name_length check (char_length(btrim(name)) between 1 and 120),
  -- Teléfono español normalizado: 9 dígitos que empiezan por 6, 7, 8 o 9, sin prefijo ni separadores.
  phone text not null
    constraint customers_phone_format check (phone ~ '^[6-9][0-9]{8}$'),
  email text
    constraint customers_email_format check (
      char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    ),
  -- NIF, NIE o CIF normalizado: mayúsculas, sin espacios ni guiones, con control válido.
  tax_id text
    constraint customers_tax_id_valid check (public.is_valid_spanish_tax_id(tax_id)),
  notes text
    constraint customers_notes_length check (char_length(btrim(notes)) between 1 and 2000),
  created_at timestamptz not null default now()
);

comment on table public.customers is 'Clientes de cada taller.';
comment on column public.customers.phone is 'Teléfono español normalizado: 9 dígitos, sin prefijo +34 ni separadores.';

create index customers_workshop_id_name_idx on public.customers (workshop_id, name);

alter table public.customers enable row level security;

-- Solo usuarios autenticados; el rol anónimo no tiene acceso a la tabla.
revoke all on table public.customers from anon;
grant select, insert, update, delete on table public.customers to authenticated;

-- Un cliente es visible y modificable solo por el dueño de su taller.
create policy "customers_select_own_workshop"
  on public.customers for select
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = customers.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "customers_insert_own_workshop"
  on public.customers for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = customers.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "customers_update_own_workshop"
  on public.customers for update
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = customers.workshop_id and w.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = customers.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "customers_delete_own_workshop"
  on public.customers for delete
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = customers.workshop_id and w.owner_id = (select auth.uid())
    )
  );

-- Búsqueda de clientes por nombre (parcial, sin distinguir mayúsculas) o por teléfono (parcial).
-- Los términos llegan ya preparados desde src/lib/customers.ts (parseCustomerSearch).
-- Se ejecuta con los permisos de quien la llama (security invoker), así que RLS se aplica.
create function public.search_customers(name_term text default null, phone_digits text default null)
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
      and c.name ilike
        '%' || replace(replace(replace(btrim(name_term), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
    or (phone_digits ~ '^[0-9]+$' and c.phone like '%' || phone_digits || '%')
  order by lower(c.name), c.id;
$$;

comment on function public.search_customers(text, text) is 'Clientes del taller del usuario que coinciden por nombre o por teléfono.';

revoke all on function public.search_customers(text, text) from public, anon;
grant execute on function public.search_customers(text, text) to authenticated;
