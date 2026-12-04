-- Órdenes de reparación y sus líneas (issue #4).
-- Cada orden es de un vehículo del mismo taller y cada línea de una orden del mismo taller.
-- Solo las ve y modifica el dueño del taller (RLS).

-- Estados de una orden (D-28). Las transiciones entre ellos y el bloqueo de las órdenes
-- entregadas o rechazadas llegan con el issue #5; aquí toda orden nace «presupuestada».
create type public.work_order_status as enum (
  'quoted',      -- presupuestada
  'approved',    -- aceptada
  'rejected',    -- rechazada
  'in_progress', -- en taller
  'ready',       -- lista
  'delivered'    -- entregada
);

-- Tipo de línea (D-31): mano de obra (horas × precio/hora) o recambio (cantidad × precio por unidad).
create type public.work_order_line_kind as enum ('labour', 'part');

-- Clave candidata (id, workshop_id) en vehículos para la clave foránea compuesta de las órdenes.
-- `id` ya es único, así que no cambia qué vehículos se admiten.
alter table public.vehicles
  add constraint vehicles_id_workshop_id_key unique (id, workshop_id);

-- Contador de órdenes por taller y año (D-33). Lo usa solo el trigger que numera las órdenes
-- (security definer): con RLS activado y sin políticas, ningún usuario lo lee ni lo cambia.
-- El contador nunca baja, así que un número no se reutiliza aunque la orden se rechace o se borre.
create table public.work_order_counters (
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  year smallint not null,
  last_number integer not null
    constraint work_order_counters_last_number_positive check (last_number > 0),
  primary key (workshop_id, year)
);

comment on table public.work_order_counters is 'Último número de orden asignado en cada taller y año. Solo lo usa assign_work_order_number().';

alter table public.work_order_counters enable row level security;
revoke all on table public.work_order_counters from anon, authenticated;

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  vehicle_id uuid not null,
  -- Numeración OR-AAAA-NNNN: año (hora de España) y número correlativo dentro del taller y el año.
  -- Los asigna siempre el trigger work_orders_20_assign_number: lo que se envíe se ignora.
  year smallint not null,
  number integer not null
    constraint work_orders_number_positive check (number > 0),
  status public.work_order_status not null default 'quoted',
  description text not null
    constraint work_orders_description_length check (char_length(btrim(description)) between 1 and 2000),
  -- Kilómetros del vehículo al abrir la orden (D-30).
  mileage_km integer not null
    constraint work_orders_mileage_km_range check (mileage_km between 0 and 9999999),
  -- Confirmación explícita de que los kilómetros son menos que los últimos registrados
  -- (cambio de cuadro, error de lectura). El trigger work_orders_10_check_mileage la exige
  -- en ese caso y la pone a false cuando no hace falta, así que solo es true si se confirmó
  -- un kilometraje menor.
  lower_mileage_confirmed boolean not null default false,
  created_at timestamptz not null default now(),

  -- El número no se repite dentro del taller y el año.
  constraint work_orders_workshop_id_year_number_key unique (workshop_id, year, number),
  -- Clave candidata para la clave foránea compuesta de las líneas.
  constraint work_orders_id_workshop_id_key unique (id, workshop_id),

  -- El vehículo tiene que ser del mismo taller que la orden (como vehículos → clientes:
  -- la comprobación de claves foráneas no pasa por RLS). Sin `on delete`: un vehículo con
  -- órdenes no se borra; al borrar el taller se borran ambos.
  constraint work_orders_vehicle_same_workshop_fkey
    foreign key (vehicle_id, workshop_id) references public.vehicles (id, workshop_id)
);

comment on table public.work_orders is 'Órdenes de reparación de los vehículos de cada taller.';
comment on column public.work_orders.number is 'Número correlativo dentro del taller y el año; se muestra como OR-AAAA-NNNN.';
comment on column public.work_orders.mileage_km is 'Kilómetros del vehículo al abrir la orden.';

create index work_orders_vehicle_id_idx on public.work_orders (vehicle_id, workshop_id);

create table public.work_order_lines (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  work_order_id uuid not null,
  kind public.work_order_line_kind not null,
  description text not null
    constraint work_order_lines_description_length check (char_length(btrim(description)) between 1 and 200),
  -- Referencia del recambio, opcional. Las líneas de mano de obra no llevan.
  reference text
    constraint work_order_lines_reference_length check (char_length(btrim(reference)) between 1 and 60),
  -- Horas (mano de obra) o cantidad (recambio) en centésimas enteras: 0,5 h = 50; 4,5 L = 450.
  -- Al ser un entero, no admite más de 2 decimales ni errores de coma flotante.
  -- Mayor que cero y como mucho 9.999,99.
  quantity_hundredths integer not null
    constraint work_order_lines_quantity_range check (quantity_hundredths between 1 and 999999),
  -- Precio por hora o por unidad, en céntimos y sin IVA (decisión 0002). Como mucho 999.999,99 €.
  unit_price_cents integer not null
    constraint work_order_lines_unit_price_range check (unit_price_cents between 0 and 99999999),
  created_at timestamptz not null default now(),

  constraint work_order_lines_reference_only_parts check (kind = 'part' or reference is null),

  -- La orden tiene que ser del mismo taller que la línea. Al borrar la orden se borran sus líneas.
  constraint work_order_lines_order_same_workshop_fkey
    foreign key (work_order_id, workshop_id) references public.work_orders (id, workshop_id)
    on delete cascade
);

comment on table public.work_order_lines is 'Líneas de las órdenes: mano de obra o recambio. El importe se calcula en src/lib/work-orders.ts.';
comment on column public.work_order_lines.quantity_hundredths is 'Horas o cantidad en centésimas enteras (1,25 = 125).';
comment on column public.work_order_lines.unit_price_cents is 'Precio por hora o por unidad, en céntimos y sin IVA.';

create index work_order_lines_work_order_id_idx on public.work_order_lines (work_order_id, workshop_id);

-- Kilómetros (D-30). Antes de crear la orden se bloquea la fila del vehículo (así dos órdenes
-- a la vez no comparan con el mismo kilometraje) y, si los kilómetros son menos que los últimos
-- registrados, se exige la confirmación explícita.
-- Se ejecuta con los permisos de quien inserta (security invoker): solo ve sus vehículos.
-- Si el vehículo no es suyo no lo encuentra, y la clave foránea compuesta rechaza la orden.
create function public.check_work_order_mileage()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_km integer;
begin
  select v.last_mileage_km
    into previous_km
    from public.vehicles as v
    where v.id = new.vehicle_id and v.workshop_id = new.workshop_id
    for update;

  if previous_km is not null and new.mileage_km < previous_km then
    if new.lower_mileage_confirmed is not true then
      raise exception 'Los kilómetros (%) son menos que los últimos registrados del vehículo (%).',
          new.mileage_km, previous_km
        using errcode = 'GT001',
              detail = previous_km::text,
              hint = 'Confirma el kilometraje con lower_mileage_confirmed = true.';
    end if;
  else
    new.lower_mileage_confirmed := false;
  end if;
  return new;
end;
$$;

-- Numeración (D-33). El contador del taller y el año se incrementa con un upsert, que bloquea
-- su fila hasta el final de la transacción: dos altas simultáneas esperan una a la otra y
-- nunca reciben el mismo número. Si el alta falla, la transacción deshace también el contador.
-- El año es el de la hora de España. Es security definer porque nadie más puede tocar el contador.
create function public.assign_work_order_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_year smallint := extract(year from (now() at time zone 'Europe/Madrid'))::smallint;
  next_number integer;
begin
  insert into public.work_order_counters as c (workshop_id, year, last_number)
    values (new.workshop_id, order_year, 1)
    on conflict (workshop_id, year) do update set last_number = c.last_number + 1
    returning c.last_number into next_number;

  new.year := order_year;
  new.number := next_number;
  return new;
end;
$$;

-- Al crear la orden, sus kilómetros pasan a ser el último kilometraje del vehículo.
-- En la misma transacción que el alta: o se guardan los dos cambios o ninguno.
create function public.update_vehicle_mileage_from_work_order()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.vehicles
    set last_mileage_km = new.mileage_km
    where id = new.vehicle_id and workshop_id = new.workshop_id;
  return null;
end;
$$;

revoke all on function public.check_work_order_mileage() from public, anon, authenticated;
revoke all on function public.assign_work_order_number() from public, anon, authenticated;
revoke all on function public.update_vehicle_mileage_from_work_order() from public, anon, authenticated;

-- Los triggers del mismo evento se ejecutan por orden alfabético de nombre.
create trigger work_orders_10_check_mileage
  before insert on public.work_orders
  for each row execute function public.check_work_order_mileage();

create trigger work_orders_20_assign_number
  before insert on public.work_orders
  for each row execute function public.assign_work_order_number();

create trigger work_orders_30_update_vehicle_mileage
  after insert on public.work_orders
  for each row execute function public.update_vehicle_mileage_from_work_order();

alter table public.work_orders enable row level security;
alter table public.work_order_lines enable row level security;

-- Solo usuarios autenticados; el rol anónimo no tiene acceso a las tablas.
revoke all on table public.work_orders from anon, authenticated;
revoke all on table public.work_order_lines from anon, authenticated;
grant select, insert, delete on table public.work_orders to authenticated;
-- De una orden ya creada solo se puede cambiar la descripción: el número, el año, el taller,
-- el vehículo y los kilómetros no cambian. El estado lo abrirá el issue #5 con sus transiciones.
grant update (description) on table public.work_orders to authenticated;
grant select, insert, update, delete on table public.work_order_lines to authenticated;

-- Una orden es visible y modificable solo por el dueño de su taller.
create policy "work_orders_select_own_workshop"
  on public.work_orders for select
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_orders.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_orders_insert_own_workshop"
  on public.work_orders for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_orders.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_orders_update_own_workshop"
  on public.work_orders for update
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_orders.workshop_id and w.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_orders.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_orders_delete_own_workshop"
  on public.work_orders for delete
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_orders.workshop_id and w.owner_id = (select auth.uid())
    )
  );

-- Una línea es visible y modificable solo por el dueño de su taller.
create policy "work_order_lines_select_own_workshop"
  on public.work_order_lines for select
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_lines.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_lines_insert_own_workshop"
  on public.work_order_lines for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_lines.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_lines_update_own_workshop"
  on public.work_order_lines for update
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_lines.workshop_id and w.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_lines.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_lines_delete_own_workshop"
  on public.work_order_lines for delete
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_lines.workshop_id and w.owner_id = (select auth.uid())
    )
  );

-- Alta de una orden desde la aplicación: toma el taller del vehículo y deja que los triggers
-- comprueben los kilómetros, asignen el número y actualicen el kilometraje del vehículo,
-- todo en una sola transacción. Devuelve el id de la orden nueva.
-- Se ejecuta con los permisos de quien la llama (security invoker), así que RLS se aplica:
-- con un vehículo de otro taller (o inexistente) falla con P0002.
create function public.create_work_order(
  target_vehicle_id uuid,
  order_description text,
  order_mileage_km integer,
  confirm_lower_mileage boolean default false
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  vehicle_workshop_id uuid;
  new_order_id uuid;
begin
  select v.workshop_id
    into vehicle_workshop_id
    from public.vehicles as v
    where v.id = target_vehicle_id;
  if not found then
    raise exception 'No se ha encontrado el vehículo.' using errcode = 'P0002';
  end if;

  -- year y number los asigna el trigger work_orders_20_assign_number.
  insert into public.work_orders
      (workshop_id, vehicle_id, description, mileage_km, lower_mileage_confirmed)
    values
      (vehicle_workshop_id, target_vehicle_id, order_description, order_mileage_km,
       coalesce(confirm_lower_mileage, false))
    returning id into new_order_id;
  return new_order_id;
end;
$$;

comment on function public.create_work_order(uuid, text, integer, boolean) is 'Crea una orden presupuestada para un vehículo del taller del usuario y devuelve su id.';

revoke all on function public.create_work_order(uuid, text, integer, boolean) from public, anon;
grant execute on function public.create_work_order(uuid, text, integer, boolean) to authenticated;
