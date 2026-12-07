import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums } from "../src/lib/supabase/types";
import {
  canTransition,
  isWorkOrderLocked,
  WORK_ORDER_STATUSES,
} from "../src/lib/work-order-status";
import {
  adminClient,
  anonymousClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "./support/users";
import { moveWorkOrderTo, seedCustomers, seedVehicles, seedWorkOrders } from "./support/workshops";

/**
 * D-28: la base de datos solo permite las transiciones de estado válidas, y son exactamente
 * las de la tabla de src/lib/work-order-status.ts (se prueban todos los pares).
 * D-29: una orden entregada o rechazada no se puede modificar, ni ella ni sus líneas,
 * tampoco escribiendo directamente en la base de datos.
 * Historial: el alta y cada cambio de estado quedan registrados con su fecha y hora.
 * D-07: un taller no puede leer el historial de otro ni cambiar el estado de sus órdenes.
 * Se prueba directamente contra la API de Supabase local.
 */
type Status = Enums<"work_order_status">;

let owner: TestUser;
let intruder: TestUser;
let ownerClient: SupabaseClient<Database>;
let intruderClient: SupabaseClient<Database>;
let ownerWorkshopId: string;
let ownerVehicleId: string;

const LINE = {
  kind: "labour" as const,
  description: "Cambio de pastillas",
  quantity_hundredths: 100,
  unit_price_cents: 4000,
};

/** Abre `count` órdenes presupuestadas (con una línea cada una) en el taller del propietario. */
async function openOrders(count: number): Promise<string[]> {
  return seedWorkOrders(
    owner,
    Array.from({ length: count }, () => ({
      vehicleId: ownerVehicleId,
      mileageKm: 1000,
      lines: [LINE],
    })),
  );
}

async function changeStatus(
  client: SupabaseClient<Database>,
  orderId: string,
  from: Status,
  to: Status,
) {
  return client.rpc("change_work_order_status", {
    target_order_id: orderId,
    from_status: from,
    to_status: to,
  });
}

async function statusOf(orderId: string): Promise<Status | undefined> {
  const { data } = await ownerClient.from("work_orders").select("status").eq("id", orderId);
  return data?.[0]?.status;
}

async function historyOf(orderId: string) {
  const { data, error } = await ownerClient
    .from("work_order_status_changes")
    .select("status, changed_at")
    .eq("work_order_id", orderId)
    .order("id");
  expect(error).toBeNull();
  return data ?? [];
}

async function lineIdOf(orderId: string): Promise<string> {
  const { data, error } = await ownerClient
    .from("work_order_lines")
    .select("id")
    .eq("work_order_id", orderId)
    .limit(1)
    .single();
  if (error) {
    throw new Error(`No se ha encontrado la línea de prueba: ${error.message}`);
  }
  return data.id;
}

test.beforeEach(async () => {
  owner = await createTestUser();
  intruder = await createTestUser();
  const [customerId] = await seedCustomers(owner, [{ name: "Ana García", phone: "612345678" }]);
  [ownerVehicleId] = await seedVehicles(owner, [
    { customer_id: customerId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
  ]);
  await seedCustomers(intruder, []);
  ownerClient = await signedInClient(owner);
  intruderClient = await signedInClient(intruder);
  const workshop = await ownerClient.from("workshops").select("id").single();
  if (workshop.error) {
    throw new Error(`No se ha encontrado el taller de prueba: ${workshop.error.message}`);
  }
  ownerWorkshopId = workshop.data.id;
});

test.afterEach(async () => {
  // Borrar el usuario borra en cascada su taller, también las órdenes entregadas o rechazadas.
  await deleteTestUser(owner);
  await deleteTestUser(intruder);
});

test("la base de datos admite exactamente las transiciones de la tabla de src/lib (todos los pares)", async () => {
  test.slow();
  const pairs = WORK_ORDER_STATUSES.flatMap((from) =>
    WORK_ORDER_STATUSES.map((to) => ({ from, to })),
  );
  expect(pairs).toHaveLength(36);

  // La regla pura de la base de datos coincide con la de src/lib/ en todos los pares.
  for (const { from, to } of pairs) {
    const { data, error } = await ownerClient.rpc("work_order_status_transition_allowed", {
      from_status: from,
      to_status: to,
    });
    expect(error).toBeNull();
    expect(data, `${from} → ${to}`).toBe(canTransition(from, to));
  }
  for (const status of WORK_ORDER_STATUSES) {
    const { data } = await ownerClient.rpc("work_order_status_locked", { status });
    expect(data, status).toBe(isWorkOrderLocked(status));
  }

  // Y la función que usa la app la aplica: una orden nueva por par, llevada al estado de origen.
  const orderIds = await openOrders(pairs.length);
  await Promise.all(
    WORK_ORDER_STATUSES.map(async (from) => {
      for (const [index, pair] of pairs.entries()) {
        if (pair.from !== from) {
          continue;
        }
        const orderId = orderIds[index] ?? "";
        await moveWorkOrderTo(ownerClient, orderId, from);
        const { error } = await changeStatus(ownerClient, orderId, from, pair.to);
        const label = `${from} → ${pair.to}`;
        if (canTransition(from, pair.to)) {
          expect(error, label).toBeNull();
          expect(await statusOf(orderId), label).toBe(pair.to);
        } else {
          expect(error?.code, label).toBe("GT003");
          expect(await statusOf(orderId), label).toBe(from);
        }
      }
    }),
  );
});

test("el historial registra el alta y cada cambio de estado con su fecha y hora", async () => {
  const before = Date.now();
  const [orderId = ""] = await openOrders(1);
  expect((await historyOf(orderId)).map((row) => row.status)).toEqual(["quoted"]);

  const { data: order } = await ownerClient
    .from("work_orders")
    .select("created_at")
    .eq("id", orderId)
    .single();
  const [created] = await historyOf(orderId);
  // El alta cuenta con la misma fecha y hora que la orden.
  expect(new Date(created?.changed_at ?? "").getTime()).toBe(
    new Date(order?.created_at ?? "").getTime(),
  );

  await moveWorkOrderTo(ownerClient, orderId, "delivered");
  const after = Date.now();

  const history = await historyOf(orderId);
  expect(history.map((row) => row.status)).toEqual([
    "quoted",
    "approved",
    "in_progress",
    "ready",
    "delivered",
  ]);
  const times = history.map((row) => new Date(row.changed_at).getTime());
  for (const [index, time] of times.entries()) {
    // Margen de 5 s por posibles diferencias de reloj entre el contenedor y la máquina.
    expect(time).toBeGreaterThanOrEqual(before - 5000);
    expect(time).toBeLessThanOrEqual(after + 5000);
    if (index > 0) {
      expect(time).toBeGreaterThan(times[index - 1] ?? 0);
    }
  }
});

test("un cambio rechazado no deja rastro en el historial", async () => {
  const [orderId = ""] = await openOrders(1);
  const jump = await changeStatus(ownerClient, orderId, "quoted", "delivered");
  expect(jump.error?.code).toBe("GT003");
  const unknown = await ownerClient.rpc("change_work_order_status", {
    target_order_id: orderId,
    from_status: "quoted",
    to_status: "cancelled" as unknown as Status,
  });
  expect(unknown.error?.code).toBe("22P02");
  expect(await statusOf(orderId)).toBe("quoted");
  expect((await historyOf(orderId)).map((row) => row.status)).toEqual(["quoted"]);
});

test("si el estado ya cambió (otra pestaña), el cambio falla con el estado actual", async () => {
  const [orderId = ""] = await openOrders(1);
  const first = await changeStatus(ownerClient, orderId, "quoted", "approved");
  expect(first.error).toBeNull();

  // La otra pestaña aún veía «presupuestada»: ni aceptar otra vez ni rechazar.
  for (const to of ["approved", "rejected"] as const) {
    const stale = await changeStatus(ownerClient, orderId, "quoted", to);
    expect(stale.error?.code, to).toBe("GT002");
    expect(stale.error?.details, to).toBe("approved");
  }
  expect(await statusOf(orderId)).toBe("approved");
  expect((await historyOf(orderId)).map((row) => row.status)).toEqual(["quoted", "approved"]);
});

test("los estados no se pueden saltar ni escribiendo directamente en la tabla", async () => {
  const [orderId = "", otherId = ""] = await openOrders(2);

  // Con la sesión del usuario, la columna del estado no se puede actualizar.
  const direct = await ownerClient
    .from("work_orders")
    .update({ status: "approved" })
    .eq("id", orderId);
  expect(direct.error?.code).toBe("42501");

  // Con la clave de servicio (que se salta RLS y permisos), los triggers lo siguen impidiendo.
  const admin = adminClient();
  for (const status of ["delivered", "in_progress", "ready"] as const) {
    const jump = await admin.from("work_orders").update({ status }).eq("id", orderId);
    expect(jump.error?.code, status).toBe("GT003");
  }
  const born = await admin.from("work_orders").insert({
    workshop_id: ownerWorkshopId,
    vehicle_id: ownerVehicleId,
    description: "Nacida entregada",
    mileage_km: 1000,
    year: 0,
    number: 0,
    status: "delivered",
  });
  expect(born.error?.code).toBe("GT003");

  // Una transición válida sí se admite, y queda en el historial.
  const valid = await admin.from("work_orders").update({ status: "approved" }).eq("id", otherId);
  expect(valid.error).toBeNull();
  const back = await admin.from("work_orders").update({ status: "quoted" }).eq("id", otherId);
  expect(back.error?.code).toBe("GT003");

  expect(await statusOf(orderId)).toBe("quoted");
  expect((await historyOf(otherId)).map((row) => row.status)).toEqual(["quoted", "approved"]);
  const { data: orders } = await ownerClient.from("work_orders").select("id");
  expect(orders).toHaveLength(2);
});

test("una orden entregada o rechazada no se puede modificar, ni ella ni sus líneas", async () => {
  test.slow();
  const admin = adminClient();
  const [openId = ""] = await openOrders(1);
  const openLineId = await lineIdOf(openId);

  for (const status of ["delivered", "rejected"] as const) {
    const [orderId = ""] = await openOrders(1);
    await moveWorkOrderTo(ownerClient, orderId, status);
    const lineId = await lineIdOf(orderId);

    for (const client of [ownerClient, admin]) {
      const who = `${status} / ${client === admin ? "clave de servicio" : "usuario"}`;

      const description = await client
        .from("work_orders")
        .update({ description: "Cambiada" })
        .eq("id", orderId);
      expect(description.error?.code, `descripción · ${who}`).toBe("GT004");

      const removeOrder = await client.from("work_orders").delete().eq("id", orderId);
      expect(removeOrder.error?.code, `borrar orden · ${who}`).toBe("GT004");

      const addLine = await client
        .from("work_order_lines")
        .insert({ ...LINE, workshop_id: ownerWorkshopId, work_order_id: orderId });
      expect(addLine.error?.code, `añadir línea · ${who}`).toBe("GT004");

      const editLine = await client
        .from("work_order_lines")
        .update({ unit_price_cents: 1 })
        .eq("id", lineId);
      expect(editLine.error?.code, `editar línea · ${who}`).toBe("GT004");

      const removeLine = await client.from("work_order_lines").delete().eq("id", lineId);
      expect(removeLine.error?.code, `borrar línea · ${who}`).toBe("GT004");

      // Tampoco se puede sacar una línea de la orden bloqueada ni meterla en ella.
      const moveOut = await client
        .from("work_order_lines")
        .update({ work_order_id: openId })
        .eq("id", lineId);
      expect(moveOut.error?.code, `sacar línea · ${who}`).toBe("GT004");
      const moveIn = await client
        .from("work_order_lines")
        .update({ work_order_id: orderId })
        .eq("id", openLineId);
      expect(moveIn.error?.code, `meter línea · ${who}`).toBe("GT004");

      // Ni volver a otro estado.
      const reopen = await client
        .from("work_orders")
        .update({ status: "quoted" })
        .eq("id", orderId);
      expect(reopen.error?.code, `reabrir · ${who}`).toBe(client === admin ? "GT003" : "42501");
    }

    // Todo sigue como estaba.
    const { data: order } = await ownerClient
      .from("work_orders")
      .select("description, status, lines:work_order_lines(id, unit_price_cents)")
      .eq("id", orderId)
      .single();
    expect(order).toEqual({
      description: "Revisión general",
      status,
      lines: [{ id: lineId, unit_price_cents: 4000 }],
    });
  }

  const { data: openLines } = await ownerClient
    .from("work_order_lines")
    .select("id")
    .eq("work_order_id", openId);
  expect(openLines).toEqual([{ id: openLineId }]);
});

test("las órdenes se pueden editar en todos los estados salvo entregada y rechazada", async () => {
  test.slow();
  const orderIds = await openOrders(WORK_ORDER_STATUSES.length);
  for (const [index, status] of WORK_ORDER_STATUSES.entries()) {
    const orderId = orderIds[index] ?? "";
    await moveWorkOrderTo(ownerClient, orderId, status);
    const lineId = await lineIdOf(orderId);
    const expected = isWorkOrderLocked(status) ? "GT004" : undefined;

    const description = await ownerClient
      .from("work_orders")
      .update({ description: `En ${status}` })
      .eq("id", orderId);
    expect(description.error?.code, `descripción · ${status}`).toBe(expected);
    const addLine = await ownerClient
      .from("work_order_lines")
      .insert({ ...LINE, workshop_id: ownerWorkshopId, work_order_id: orderId });
    expect(addLine.error?.code, `añadir línea · ${status}`).toBe(expected);
    const editLine = await ownerClient
      .from("work_order_lines")
      .update({ unit_price_cents: 5000 })
      .eq("id", lineId);
    expect(editLine.error?.code, `editar línea · ${status}`).toBe(expected);
    const removeLine = await ownerClient.from("work_order_lines").delete().eq("id", lineId);
    expect(removeLine.error?.code, `borrar línea · ${status}`).toBe(expected);
  }
});

test("al borrar el usuario (clave de servicio) se borran también sus órdenes entregadas y rechazadas", async () => {
  const [delivered = "", rejected = ""] = await openOrders(2);
  await moveWorkOrderTo(ownerClient, delivered, "delivered");
  await moveWorkOrderTo(ownerClient, rejected, "rejected");

  // El dueño no puede borrar su taller (issue #6): las órdenes se conservan.
  const refused = await ownerClient.from("workshops").delete().eq("id", ownerWorkshopId);
  expect(refused.error?.code).toBe("42501");

  // Solo el administrador, al borrar el usuario de Auth, borra en cascada su taller y todo
  // lo que cuelga de él, también las órdenes bloqueadas (la excepción de los triggers).
  await deleteTestUser(owner);

  const admin = adminClient();
  for (const table of ["work_orders", "work_order_lines", "work_order_status_changes"] as const) {
    const { data, error } = await admin
      .from(table)
      .select("workshop_id")
      .eq("workshop_id", ownerWorkshopId);
    expect(error, table).toBeNull();
    expect(data, table).toEqual([]);
  }
});

test("al borrar una orden abierta se borra su historial", async () => {
  const [orderId = ""] = await openOrders(1);
  await moveWorkOrderTo(ownerClient, orderId, "ready");
  const removed = await ownerClient.from("work_orders").delete().eq("id", orderId).select("id");
  expect(removed.data).toEqual([{ id: orderId }]);
  const { data } = await adminClient()
    .from("work_order_status_changes")
    .select("id")
    .eq("work_order_id", orderId);
  expect(data).toEqual([]);
});

test("un taller no ve el historial de otro ni cambia el estado de sus órdenes", async () => {
  const [orderId = ""] = await openOrders(1);

  const history = await intruderClient.from("work_order_status_changes").select("id");
  expect(history.error).toBeNull();
  expect(history.data).toEqual([]);

  for (const to of ["approved", "rejected"] as const) {
    const change = await changeStatus(intruderClient, orderId, "quoted", to);
    // Igual que si no existiera: no revela que la orden es de otro taller.
    expect(change.error?.code, to).toBe("P0002");
  }
  const missing = await changeStatus(
    ownerClient,
    "00000000-0000-4000-8000-000000000000",
    "quoted",
    "approved",
  );
  expect(missing.error?.code).toBe("P0002");

  expect(await statusOf(orderId)).toBe("quoted");
  expect((await historyOf(orderId)).map((row) => row.status)).toEqual(["quoted"]);
});

test("el historial no se puede crear, cambiar ni borrar a mano, ni en el propio taller ni en otro", async () => {
  const [orderId = ""] = await openOrders(1);
  const intruderWorkshop = await intruderClient.from("workshops").select("id").single();

  for (const [client, workshopId] of [
    [ownerClient, ownerWorkshopId],
    [intruderClient, ownerWorkshopId],
    [intruderClient, intruderWorkshop.data?.id ?? ""],
  ] as const) {
    const insert = await client
      .from("work_order_status_changes")
      .insert({ workshop_id: workshopId, work_order_id: orderId, status: "delivered" });
    expect(insert.error?.code).toBe("42501");
  }

  for (const client of [ownerClient, intruderClient]) {
    const update = await client
      .from("work_order_status_changes")
      .update({ status: "delivered", changed_at: "2000-01-01T00:00:00Z" })
      .eq("work_order_id", orderId);
    expect(update.error?.code).toBe("42501");

    const remove = await client
      .from("work_order_status_changes")
      .delete()
      .eq("work_order_id", orderId);
    expect(remove.error?.code).toBe("42501");
  }

  const history = await historyOf(orderId);
  expect(history.map((row) => row.status)).toEqual(["quoted"]);
});

test("sin sesión no se puede leer el historial ni cambiar el estado", async () => {
  const [orderId = ""] = await openOrders(1);
  const anon = anonymousClient();

  const read = await anon.from("work_order_status_changes").select("id");
  expect(read.error?.code).toBe("42501");

  const change = await changeStatus(anon, orderId, "quoted", "approved");
  expect(change.error?.code).toBe("42501");
  expect(await statusOf(orderId)).toBe("quoted");
});
