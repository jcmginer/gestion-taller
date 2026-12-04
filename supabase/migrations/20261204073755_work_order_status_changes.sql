-- Estados de la orden, historial de cambios y bloqueo de edición (issue #5).
--
-- D-28: una orden solo cambia de estado por transiciones válidas:
--   presupuestada → aceptada o rechazada; aceptada → en taller; en taller → lista; lista → entregada.
-- D-29: una orden entregada o rechazada no se puede editar, ni ella ni sus líneas.
--
-- La tabla de transiciones también vive en src/lib/work-order-status.ts. Para que no diverjan,
-- la prueba de base de datos e2e/work-order-status.db.spec.ts intenta todos los pares de estados
-- contra esta base de datos y compara el resultado con la tabla de src/lib/.
--
-- Códigos de error propios (los traduce src/lib/data/postgres-errors.ts):
--   GT002 · el estado de la orden ya no es el que se esperaba (otra pestaña lo cambió).
--   GT003 · transición de estado no válida.
--   GT004 · la orden está entregada o rechazada y no se puede modificar.

-- --- Reglas puras ----------------------------------------------------------------------------

-- Transiciones válidas (D-28). Sin saltos, sin volver atrás y sin «cambiar» al mismo estado.
create function public.work_order_status_transition_allowed(
  from_status public.work_order_status,
  to_status public.work_order_status
)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select (from_status::text, to_status::text) in (
    ('quoted', 'approved'),
    ('quoted', 'rejected'),
    ('approved', 'in_progress'),
    ('in_progress', 'ready'),
    ('ready', 'delivered')
  );
$$;

comment on function public.work_order_status_transition_allowed(public.work_order_status, public.work_order_status) is 'Transiciones de estado válidas (D-28). La misma tabla está en src/lib/work-order-status.ts.';

-- Estados en los que la orden queda bloqueada (D-29).
create function public.work_order_status_locked(status public.work_order_status)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select status in ('delivered', 'rejected');
$$;

comment on function public.work_order_status_locked(public.work_order_status) is 'Estados en los que la orden y sus líneas ya no se pueden modificar (D-29).';

-- Son funciones puras: las usan los triggers, que se ejecutan con los permisos de quien escribe.
revoke all on function public.work_order_status_transition_allowed(public.work_order_status, public.work_order_status) from public, anon;
revoke all on function public.work_order_status_locked(public.work_order_status) from public, anon;
grant execute on function public.work_order_status_transition_allowed(public.work_order_status, public.work_order_status) to authenticated, service_role;
grant execute on function public.work_order_status_locked(public.work_order_status) to authenticated, service_role;

-- --- Historial de cambios de estado ------------------------------------------------------------

-- Cada cambio de estado (y el alta, como primer registro «presupuestada») con su fecha y hora.
-- Lo escriben solo los triggers de work_orders, en la misma transacción que el cambio.
create table public.work_order_status_changes (
  id bigint generated always as identity primary key,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  work_order_id uuid not null,
  status public.work_order_status not null,
  changed_at timestamptz not null default now(),

  -- La orden tiene que ser del mismo taller. Al borrar la orden se borra su historial.
  constraint work_order_status_changes_order_same_workshop_fkey
    foreign key (work_order_id, workshop_id) references public.work_orders (id, workshop_id)
    on delete cascade
);

comment on table public.work_order_status_changes is 'Historial de estados de cada orden: el alta y cada cambio, con su fecha y hora. Lo escriben los triggers de work_orders.';

create index work_order_status_changes_work_order_id_idx
  on public.work_order_status_changes (work_order_id, workshop_id);

-- Las órdenes ya existentes (creadas en el issue #4) nacieron presupuestadas y no han podido
-- cambiar de estado: su primer registro es el alta.
insert into public.work_order_status_changes (workshop_id, work_order_id, status, changed_at)
  select o.workshop_id, o.id, 'quoted', o.created_at
    from public.work_orders as o;

alter table public.work_order_status_changes enable row level security;

-- El historial solo se lee desde la aplicación: nadie lo escribe, cambia ni borra a mano.
-- Las políticas limitan además cada operación al taller del usuario (D-09).
revoke all on table public.work_order_status_changes from anon, authenticated;
grant select on table public.work_order_status_changes to authenticated;

create policy "work_order_status_changes_select_own_workshop"
  on public.work_order_status_changes for select
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_status_changes.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_status_changes_insert_own_workshop"
  on public.work_order_status_changes for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_status_changes.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_status_changes_update_own_workshop"
  on public.work_order_status_changes for update
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_status_changes.workshop_id and w.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_status_changes.workshop_id and w.owner_id = (select auth.uid())
    )
  );

create policy "work_order_status_changes_delete_own_workshop"
  on public.work_order_status_changes for delete
  to authenticated
  using (
    exists (
      select 1 from public.workshops as w
      where w.id = work_order_status_changes.workshop_id and w.owner_id = (select auth.uid())
    )
  );

-- --- Triggers de las órdenes --------------------------------------------------------------------

-- Toda orden nace presupuestada: no se puede crear ya aceptada, entregada... (sería un salto).
create function public.check_work_order_initial_status()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status <> 'quoted' then
    raise exception 'Una orden nueva tiene que nacer presupuestada.'
      using errcode = 'GT003';
  end if;
  return new;
end;
$$;

-- Al cambiar una orden: el estado solo avanza por transiciones válidas (D-28) y una orden
-- entregada o rechazada no admite ningún cambio (D-29). Se aplica a cualquier rol que escriba
-- en la tabla, también a la clave de servicio.
create function public.check_work_order_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if not public.work_order_status_transition_allowed(old.status, new.status) then
      raise exception 'No se puede pasar una orden de «%» a «%».', old.status, new.status
        using errcode = 'GT003',
              detail = old.status::text;
    end if;
  elsif public.work_order_status_locked(old.status) then
    raise exception 'La orden está «%» y no se puede modificar.', old.status
      using errcode = 'GT004',
            detail = old.status::text;
  end if;
  return new;
end;
$$;

-- Una orden entregada o rechazada no se borra. Solo se borra con su taller (al borrar el
-- taller o su usuario), que ya no existe cuando la cascada llega a la orden.
create function public.prevent_locked_work_order_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if public.work_order_status_locked(old.status)
     and exists (select 1 from public.workshops as w where w.id = old.workshop_id) then
    raise exception 'La orden está «%» y no se puede borrar.', old.status
      using errcode = 'GT004',
            detail = old.status::text;
  end if;
  return old;
end;
$$;

-- Registra el alta y cada cambio de estado, en la misma transacción. Es security definer
-- porque nadie más puede escribir en el historial.
create function public.record_work_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.work_order_status_changes (workshop_id, work_order_id, status, changed_at)
    values (
      new.workshop_id,
      new.id,
      new.status,
      case when tg_op = 'INSERT' then new.created_at else now() end
    );
  return null;
end;
$$;

revoke all on function public.check_work_order_initial_status() from public, anon, authenticated;
revoke all on function public.check_work_order_update() from public, anon, authenticated;
revoke all on function public.prevent_locked_work_order_delete() from public, anon, authenticated;
revoke all on function public.record_work_order_status_change() from public, anon, authenticated;

-- Los triggers del mismo evento se ejecutan por orden alfabético de nombre.
create trigger work_orders_05_check_initial_status
  before insert on public.work_orders
  for each row execute function public.check_work_order_initial_status();

create trigger work_orders_40_record_initial_status
  after insert on public.work_orders
  for each row execute function public.record_work_order_status_change();

create trigger work_orders_50_check_update
  before update on public.work_orders
  for each row execute function public.check_work_order_update();

create trigger work_orders_60_record_status_change
  after update of status on public.work_orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.record_work_order_status_change();

create trigger work_orders_70_prevent_locked_delete
  before delete on public.work_orders
  for each row execute function public.prevent_locked_work_order_delete();

-- --- Trigger de las líneas -----------------------------------------------------------------------

-- Las líneas de una orden entregada o rechazada no se añaden, cambian ni borran (D-29).
-- La fila de la orden se bloquea en modo compartido: si a la vez se está cambiando su estado,
-- se espera a que termine y se comprueba con el estado ya guardado.
-- Se ejecuta con los permisos de quien escribe (security invoker): si la orden es de otro
-- taller no la ve, y son RLS y la clave foránea las que rechazan la línea, sin revelar nada.
-- Al borrar la orden (o su taller) en cascada, la orden (o el taller) ya no existe y se permite.
create function public.check_work_order_line_order_editable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  order_ids uuid[];
  order_workshop_ids uuid[];
  order_status public.work_order_status;
  i integer;
begin
  if tg_op = 'INSERT' then
    order_ids := array[new.work_order_id];
    order_workshop_ids := array[new.workshop_id];
  elsif tg_op = 'UPDATE' then
    order_ids := array[old.work_order_id, new.work_order_id];
    order_workshop_ids := array[old.workshop_id, new.workshop_id];
  else
    order_ids := array[old.work_order_id];
    order_workshop_ids := array[old.workshop_id];
  end if;

  for i in 1 .. array_length(order_ids, 1) loop
    select o.status
      into order_status
      from public.work_orders as o
      where o.id = order_ids[i] and o.workshop_id = order_workshop_ids[i]
      for share;

    if found
       and public.work_order_status_locked(order_status)
       and exists (select 1 from public.workshops as w where w.id = order_workshop_ids[i]) then
      raise exception 'La orden está «%» y sus líneas no se pueden modificar.', order_status
        using errcode = 'GT004',
              detail = order_status::text;
    end if;
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.check_work_order_line_order_editable() from public, anon, authenticated;

create trigger work_order_lines_10_check_order_editable
  before insert or update or delete on public.work_order_lines
  for each row execute function public.check_work_order_line_order_editable();

-- --- Cambio de estado desde la aplicación ---------------------------------------------------------

-- Cambia el estado de una orden del taller del usuario. `from_status` es el estado que veía el
-- usuario: si la orden ya no está en él (otra pestaña lo cambió), falla con GT002 y el estado
-- actual en `details`. Si la transición no es válida, falla con GT003.
-- La columna `status` no se puede actualizar directamente (no hay permiso), así que la función
-- es security definer y comprueba ella misma que la orden es del taller del usuario.
-- El trigger work_orders_60_record_status_change registra el cambio en la misma transacción.
create function public.change_work_order_status(
  target_order_id uuid,
  from_status public.work_order_status,
  to_status public.work_order_status
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_status public.work_order_status;
begin
  select o.status
    into current_status
    from public.work_orders as o
    join public.workshops as w on w.id = o.workshop_id
    where o.id = target_order_id and w.owner_id = (select auth.uid())
    for update of o;
  if not found then
    raise exception 'No se ha encontrado la orden.' using errcode = 'P0002';
  end if;

  if current_status is distinct from from_status then
    raise exception 'La orden ya no está «%»: ahora está «%».', from_status, current_status
      using errcode = 'GT002',
            detail = current_status::text;
  end if;

  if to_status is null
     or not public.work_order_status_transition_allowed(current_status, to_status) then
    raise exception 'No se puede pasar una orden de «%» a «%».', current_status, to_status
      using errcode = 'GT003',
            detail = current_status::text;
  end if;

  update public.work_orders
    set status = to_status
    where id = target_order_id;
end;
$$;

comment on function public.change_work_order_status(uuid, public.work_order_status, public.work_order_status) is 'Cambia el estado de una orden del taller del usuario por una transición válida (D-28) y lo registra en el historial.';

revoke all on function public.change_work_order_status(uuid, public.work_order_status, public.work_order_status) from public, anon;
grant execute on function public.change_work_order_status(uuid, public.work_order_status, public.work_order_status) to authenticated;
