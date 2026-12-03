-- Vehículos de los clientes del taller. Cada vehículo pertenece a un cliente del mismo taller
-- y solo lo ve el dueño de ese taller (RLS).

-- Clave candidata (id, workshop_id) en clientes para la clave foránea compuesta de vehículos.
-- `id` ya es único, así que esta restricción no cambia qué clientes se admiten: solo permite
-- que vehículos referencie la pareja cliente + taller.
alter table public.customers
  add constraint customers_id_workshop_id_key unique (id, workshop_id);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  customer_id uuid not null,
  -- Matrícula normalizada: mayúsculas, solo letras y dígitos, de 2 a 12 caracteres.
  -- No se exige el formato español actual para admitir matrículas antiguas, históricas o extranjeras.
  plate text not null
    constraint vehicles_plate_format check (plate ~ '^[A-Z0-9]{2,12}$'),
  make text not null
    constraint vehicles_make_length check (char_length(btrim(make)) between 1 and 60),
  model text not null
    constraint vehicles_model_length check (char_length(btrim(model)) between 1 and 80),
  -- Año de fabricación, de 1900 al año actual + 1 (modelos del año siguiente).
  -- El límite superior solo crece con el tiempo, así que una fila válida lo sigue siendo
  -- siempre (también al restaurar una copia). Se usa el año en UTC, como src/lib/vehicles.ts.
  year smallint
    constraint vehicles_year_range check (
      year between 1900 and extract(year from (now() at time zone 'UTC'))::integer + 1
    ),
  -- Número de bastidor (VIN): 17 letras o dígitos en mayúsculas, sin I, O ni Q.
  vin text
    constraint vehicles_vin_format check (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  -- Último kilometraje conocido, en kilómetros enteros.
  last_mileage_km integer
    constraint vehicles_last_mileage_km_range check (last_mileage_km between 0 and 9999999),
  created_at timestamptz not null default now(),

  -- La matrícula es única dentro de cada taller (otro taller puede tener la misma).
  constraint vehicles_workshop_id_plate_key unique (workshop_id, plate),

  -- El cliente tiene que ser del mismo taller que el vehículo.
  -- Con una clave foránea simple sobre customer_id bastaría conocer el id de un cliente ajeno
  -- para vincularle un vehículo: la comprobación de claves foráneas no pasa por RLS, y la
  -- política de inserción solo mira workshop_id. La clave compuesta lo impide para cualquier
  -- rol (incluido el de servicio), sin triggers, y además impide mover a otro taller un
  -- cliente que tenga vehículos. Sin `on delete`: un cliente con vehículos no se borra
  -- (los vehículos tendrán historial de órdenes); al borrar el taller se borran ambos.
  constraint vehicles_customer_same_workshop_fkey
    foreign key (customer_id, workshop_id) references public.customers (id, workshop_id)
);

comment on table public.vehicles is 'Vehículos de los clientes de cada taller.';
comment on column public.vehicles.plate is 'Matrícula normalizada: mayúsculas, solo letras y dígitos.';
comment on column public.vehicles.last_mileage_km is 'Último kilometraje conocido del vehículo, en km.';

create index vehicles_customer_id_idx on public.vehicles (customer_id, workshop_id);

alter table public.vehicles enable row level security;

-- Solo usuarios autenticados; el rol anónimo no tiene acceso a la tabla.
revoke all on table public.vehicles from anon;
grant select, insert, update, delete on table public.vehicles to authenticated;

-- Un vehículo es visible y modificable solo por el dueño de su taller.
create policy "vehicles_select_own_workshop"
  on public.vehicles for select
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = vehicles.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "vehicles_insert_own_workshop"
  on public.vehicles for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = vehicles.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "vehicles_update_own_workshop"
  on public.vehicles for update
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = vehicles.workshop_id and w.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = vehicles.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "vehicles_delete_own_workshop"
  on public.vehicles for delete
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = vehicles.workshop_id and w.owner_id = (select auth.uid())
    )
  );

-- Búsqueda de vehículos por matrícula, completa o parcial.
-- Ignora mayúsculas, espacios, guiones y puntos en lo que se escribe (como parsePlateSearch
-- en src/lib/vehicles.ts). Si queda algo que no son letras ni dígitos, no coincide nada.
-- Se busca con strpos, no con like, así que no hay comodines que escapar.
-- Se ejecuta con los permisos de quien la llama (security invoker), así que RLS se aplica.
create function public.search_vehicles(plate_term text default null)
returns setof public.vehicles
language sql
stable
security invoker
set search_path = ''
as $$
  with term as (
    select upper(regexp_replace(coalesce(plate_term, ''), '[[:space:].-]', '', 'g')) as value
  )
  select v.*
  from public.vehicles as v, term
  where term.value = ''
    or (term.value ~ '^[A-Z0-9]+$' and strpos(v.plate, term.value) > 0)
  order by v.plate, v.id;
$$;

comment on function public.search_vehicles(text) is 'Vehículos del taller del usuario cuya matrícula contiene el texto buscado.';

revoke all on function public.search_vehicles(text) from public, anon;
grant execute on function public.search_vehicles(text) to authenticated;
