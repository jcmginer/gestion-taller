-- Talleres: uno por usuario. El resto de tablas de negocio colgarán de aquí con `workshop_id`.

create table public.workshops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null default 'Mi taller'
    constraint workshops_name_length check (char_length(btrim(name)) between 1 and 120),
  -- CIF/NIF opcional: 9 caracteres alfanuméricos en mayúsculas, sin espacios ni guiones.
  tax_id text
    constraint workshops_tax_id_format check (tax_id ~ '^[A-Z0-9]{9}$'),
  -- Importes en céntimos enteros (decisión 0002).
  default_hourly_rate_cents integer not null default 4500
    constraint workshops_default_hourly_rate_non_negative check (default_hourly_rate_cents >= 0),
  created_at timestamptz not null default now()
);

comment on table public.workshops is 'Taller de cada usuario (uno por usuario).';
comment on column public.workshops.default_hourly_rate_cents is 'Precio/hora por defecto, en céntimos y sin IVA.';

alter table public.workshops enable row level security;

-- Solo usuarios autenticados; el rol anónimo no tiene acceso a la tabla.
revoke all on table public.workshops from anon;
grant select, insert, update, delete on table public.workshops to authenticated;

create policy "workshops_select_own"
  on public.workshops for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "workshops_insert_own"
  on public.workshops for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "workshops_update_own"
  on public.workshops for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "workshops_delete_own"
  on public.workshops for delete
  to authenticated
  using (owner_id = (select auth.uid()));
