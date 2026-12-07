import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesInsert, TablesUpdate } from "../src/lib/supabase/types";
import { createWorkshop } from "./support/workshops";
import {
  anonymousClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "./support/users";

/**
 * D-07: un taller no puede leer, crear, modificar ni borrar las órdenes ni las líneas de otro,
 * ni colgar una orden de un vehículo ajeno o una línea de una orden ajena.
 * D-15, D-30, D-31 y D-33: las reglas de las órdenes también las impone la base de datos.
 * Se prueba directamente contra la API de Supabase local con la sesión de cada usuario.
 */
let owner: TestUser;
let intruder: TestUser;
let ownerClient: SupabaseClient<Database>;
let intruderClient: SupabaseClient<Database>;
let ownerWorkshopId: string;
let intruderWorkshopId: string;
let ownerVehicleId: string;
let intruderVehicleId: string;
let orderId: string;
let lineId: string;

/** Año actual en España: el que lleva el número de las órdenes. */
function madridYear(): number {
  return Number(
    new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Europe/Madrid" }).format(
      new Date(),
    ),
  );
}

async function createVehicle(
  client: SupabaseClient<Database>,
  workshopId: string,
  plate: string,
  lastMileageKm: number | null,
): Promise<string> {
  const customer = await client
    .from("customers")
    .insert({ name: "Cliente", phone: "612345678", workshop_id: workshopId })
    .select("id")
    .single();
  if (customer.error) {
    throw new Error(`No se ha podido crear el cliente de prueba: ${customer.error.message}`);
  }
  const vehicle = await client
    .from("vehicles")
    .insert({
      workshop_id: workshopId,
      customer_id: customer.data.id,
      plate,
      make: "Seat",
      model: "Ibiza",
      last_mileage_km: lastMileageKm,
    })
    .select("id")
    .single();
  if (vehicle.error) {
    throw new Error(`No se ha podido crear el vehículo de prueba: ${vehicle.error.message}`);
  }
  return vehicle.data.id;
}

async function createOrder(
  client: SupabaseClient<Database>,
  vehicleId: string,
  mileageKm: number,
  confirmLowerMileage = false,
) {
  return client.rpc("create_work_order", {
    target_vehicle_id: vehicleId,
    order_description: "Ruido al frenar",
    order_mileage_km: mileageKm,
    confirm_lower_mileage: confirmLowerMileage,
  });
}

async function orderNumbers(client: SupabaseClient<Database>): Promise<number[]> {
  const { data, error } = await client.from("work_orders").select("number").order("number");
  expect(error).toBeNull();
  return (data ?? []).map((row) => row.number);
}

async function lastMileage(client: SupabaseClient<Database>, vehicleId: string) {
  const { data } = await client.from("vehicles").select("last_mileage_km").eq("id", vehicleId);
  return data?.[0]?.last_mileage_km;
}

const LABOUR_LINE = {
  kind: "labour" as const,
  description: "Cambio de pastillas",
  quantity_hundredths: 125,
  unit_price_cents: 4500,
};

test.beforeEach(async () => {
  owner = await createTestUser();
  intruder = await createTestUser();
  ownerClient = await signedInClient(owner);
  intruderClient = await signedInClient(intruder);
  ownerWorkshopId = await createWorkshop(ownerClient, owner, "Taller del propietario");
  intruderWorkshopId = await createWorkshop(intruderClient, intruder, "Otro taller");
  ownerVehicleId = await createVehicle(ownerClient, ownerWorkshopId, "1234BCD", 1000);
  intruderVehicleId = await createVehicle(intruderClient, intruderWorkshopId, "5678XYZ", null);

  const order = await createOrder(ownerClient, ownerVehicleId, 1500);
  if (order.error || !order.data) {
    throw new Error(`No se ha podido crear la orden de prueba: ${order.error?.message}`);
  }
  orderId = order.data;

  const line = await ownerClient
    .from("work_order_lines")
    .insert({ ...LABOUR_LINE, workshop_id: ownerWorkshopId, work_order_id: orderId })
    .select("id")
    .single();
  if (line.error) {
    throw new Error(`No se ha podido crear la línea de prueba: ${line.error.message}`);
  }
  lineId = line.data.id;
});

test.afterEach(async () => {
  await deleteTestUser(owner);
  await deleteTestUser(intruder);
});

test("un taller no ve las órdenes ni las líneas de otro", async () => {
  const orders = await intruderClient.from("work_orders").select("id");
  expect(orders.error).toBeNull();
  expect(orders.data).toEqual([]);
  const byId = await intruderClient.from("work_orders").select("id").eq("id", orderId);
  expect(byId.data).toEqual([]);

  const lines = await intruderClient.from("work_order_lines").select("id");
  expect(lines.error).toBeNull();
  expect(lines.data).toEqual([]);

  const own = await ownerClient.from("work_orders").select("id, status, number");
  expect(own.data).toEqual([{ id: orderId, status: "quoted", number: 1 }]);
  const ownLines = await ownerClient.from("work_order_lines").select("id");
  expect(ownLines.data).toEqual([{ id: lineId }]);
});

test("no se puede abrir una orden en el taller de otro ni para un vehículo ajeno", async () => {
  // Con la función de la app y el vehículo de otro taller: no lo encuentra.
  const viaRpc = await createOrder(intruderClient, ownerVehicleId, 2000);
  expect(viaRpc.error?.code).toBe("P0002");

  // Directamente en el taller de otro.
  const foreignWorkshop = await intruderClient.from("work_orders").insert({
    workshop_id: ownerWorkshopId,
    vehicle_id: ownerVehicleId,
    description: "Intrusa",
    mileage_km: 2000,
    year: 2000,
    number: 1,
  });
  expect(foreignWorkshop.error?.code).toBe("42501");

  // En el taller propio, pero con el vehículo de otro (cuyo id conoce).
  const foreignVehicle = await intruderClient.from("work_orders").insert({
    workshop_id: intruderWorkshopId,
    vehicle_id: ownerVehicleId,
    description: "Intrusa",
    mileage_km: 2000,
    year: 2000,
    number: 1,
  });
  expect(foreignVehicle.error?.code).toBe("23503");

  // Nada de lo anterior toca el vehículo ni consume números del propietario.
  expect(await lastMileage(ownerClient, ownerVehicleId)).toBe(1500);
  const next = await createOrder(ownerClient, ownerVehicleId, 1600);
  expect(next.error).toBeNull();
  expect(await orderNumbers(ownerClient)).toEqual([1, 2]);
});

test("no se puede añadir una línea a una orden de otro taller", async () => {
  // Directamente en el taller de otro.
  const foreignWorkshop = await intruderClient
    .from("work_order_lines")
    .insert({ ...LABOUR_LINE, workshop_id: ownerWorkshopId, work_order_id: orderId });
  expect(foreignWorkshop.error?.code).toBe("42501");

  // En el taller propio, pero colgada de la orden de otro.
  const foreignOrder = await intruderClient
    .from("work_order_lines")
    .insert({ ...LABOUR_LINE, workshop_id: intruderWorkshopId, work_order_id: orderId });
  expect(foreignOrder.error?.code).toBe("23503");

  const lines = await ownerClient.from("work_order_lines").select("id");
  expect(lines.data).toEqual([{ id: lineId }]);
});

test("no se puede modificar ni borrar una orden o una línea de otro taller", async () => {
  const updateOrder = await intruderClient
    .from("work_orders")
    .update({ description: "Modificada" })
    .eq("id", orderId)
    .select("id");
  expect(updateOrder.data).toEqual([]);

  const deleteOrder = await intruderClient
    .from("work_orders")
    .delete()
    .eq("id", orderId)
    .select("id");
  expect(deleteOrder.data).toEqual([]);

  const updateLine = await intruderClient
    .from("work_order_lines")
    .update({ unit_price_cents: 1 })
    .eq("id", lineId)
    .select("id");
  expect(updateLine.data).toEqual([]);

  const deleteLine = await intruderClient
    .from("work_order_lines")
    .delete()
    .eq("id", lineId)
    .select("id");
  expect(deleteLine.data).toEqual([]);

  const order = await ownerClient.from("work_orders").select("description").eq("id", orderId);
  expect(order.data).toEqual([{ description: "Ruido al frenar" }]);
  const line = await ownerClient
    .from("work_order_lines")
    .select("unit_price_cents")
    .eq("id", lineId);
  expect(line.data).toEqual([{ unit_price_cents: 4500 }]);
});

test("no se puede pasar una línea a otro taller ni a una orden ajena", async () => {
  const otherOrder = await createOrder(intruderClient, intruderVehicleId, 10);
  expect(otherOrder.error).toBeNull();

  const toWorkshop = await ownerClient
    .from("work_order_lines")
    .update({ workshop_id: intruderWorkshopId })
    .eq("id", lineId);
  expect(toWorkshop.error?.code).toBe("42501");

  const toOrder = await ownerClient
    .from("work_order_lines")
    .update({ work_order_id: otherOrder.data ?? "" })
    .eq("id", lineId);
  expect(toOrder.error?.code).toBe("23503");

  const both = await ownerClient
    .from("work_order_lines")
    .update({ workshop_id: intruderWorkshopId, work_order_id: otherOrder.data ?? "" })
    .eq("id", lineId);
  expect(both.error?.code).toBe("42501");
});

test("de una orden creada solo se puede cambiar la descripción", async () => {
  for (const values of [
    { number: 99 },
    { year: 2000 },
    { workshop_id: intruderWorkshopId },
    { vehicle_id: intruderVehicleId },
    { mileage_km: 1 },
    { lower_mileage_confirmed: true },
    { status: "delivered" as const },
  ]) {
    const { error } = await ownerClient.from("work_orders").update(values).eq("id", orderId);
    expect(error?.code, JSON.stringify(values)).toBe("42501");
  }

  const description = await ownerClient
    .from("work_orders")
    .update({ description: "Ruido al frenar y vibración" })
    .eq("id", orderId)
    .select("description, number, status");
  expect(description.error).toBeNull();
  expect(description.data).toEqual([
    { description: "Ruido al frenar y vibración", number: 1, status: "quoted" },
  ]);
});

test("sin sesión no se puede leer ni crear órdenes ni líneas", async () => {
  const anon = anonymousClient();

  const readOrders = await anon.from("work_orders").select("id");
  expect(readOrders.error?.code).toBe("42501");
  const readLines = await anon.from("work_order_lines").select("id");
  expect(readLines.error?.code).toBe("42501");
  const readCounters = await anon.from("work_order_counters").select("year");
  expect(readCounters.error?.code).toBe("42501");

  const rpc = await createOrder(anon, ownerVehicleId, 2000);
  expect(rpc.error?.code).toBe("42501");

  const insertLine = await anon
    .from("work_order_lines")
    .insert({ ...LABOUR_LINE, workshop_id: ownerWorkshopId, work_order_id: orderId });
  expect(insertLine.error?.code).toBe("42501");
});

test("el contador de números no se puede leer ni tocar", async () => {
  const read = await ownerClient.from("work_order_counters").select("year, last_number");
  expect(read.error?.code).toBe("42501");

  const reset = await ownerClient
    .from("work_order_counters")
    .update({ last_number: 0 })
    .eq("workshop_id", ownerWorkshopId);
  expect(reset.error?.code).toBe("42501");

  const insert = await ownerClient
    .from("work_order_counters")
    .insert({ workshop_id: ownerWorkshopId, year: madridYear() + 1, last_number: 1 });
  expect(insert.error?.code).toBe("42501");

  // Borrar el contador reiniciaría la numeración y repetiría números (D-33): ni el dueño
  // ni otro taller pueden.
  for (const client of [ownerClient, intruderClient]) {
    const removed = await client
      .from("work_order_counters")
      .delete()
      .eq("workshop_id", ownerWorkshopId);
    expect(removed.error?.code).toBe("42501");
  }

  // El contador sigue intacto: la siguiente orden no repite el número 1.
  const next = await createOrder(ownerClient, ownerVehicleId, 1600);
  expect(next.error).toBeNull();
  expect(await orderNumbers(ownerClient)).toEqual([1, 2]);
});

test("las órdenes se numeran por taller y año (hora de España) y el número no se reutiliza", async () => {
  const year = madridYear();
  const second = await createOrder(ownerClient, ownerVehicleId, 1600);
  expect(second.error).toBeNull();

  // Lo que se envíe como número o año se ignora: lo asigna la base de datos.
  const direct = await ownerClient
    .from("work_orders")
    .insert({
      workshop_id: ownerWorkshopId,
      vehicle_id: ownerVehicleId,
      description: "Con número elegido",
      mileage_km: 1700,
      year: 1999,
      number: 1,
    })
    .select("year, number")
    .single();
  expect(direct.error).toBeNull();
  expect(direct.data).toEqual({ year, number: 3 });

  // Borrar la última orden no libera su número.
  const removed = await ownerClient.from("work_orders").delete().eq("number", 3).select("id");
  expect(removed.data).toHaveLength(1);
  const fourth = await createOrder(ownerClient, ownerVehicleId, 1800);
  expect(fourth.error).toBeNull();

  const { data } = await ownerClient.from("work_orders").select("year, number").order("number");
  expect(data).toEqual([
    { year, number: 1 },
    { year, number: 2 },
    { year, number: 4 },
  ]);

  // Otro taller tiene su propia numeración.
  const other = await createOrder(intruderClient, intruderVehicleId, 10);
  expect(other.error).toBeNull();
  expect(await orderNumbers(intruderClient)).toEqual([1]);
});

test("las altas simultáneas reciben números distintos y correlativos", async () => {
  const vehicleIds = await Promise.all(
    ["A", "B", "C", "D", "E"].map((letter) =>
      createVehicle(ownerClient, ownerWorkshopId, `CONC${letter}`, null),
    ),
  );
  // Diez altas a la vez (dos por vehículo) en conexiones distintas.
  const results = await Promise.all(
    [...vehicleIds, ...vehicleIds].map((vehicleId, index) =>
      createOrder(ownerClient, vehicleId, 100 + index, true),
    ),
  );
  for (const result of results) {
    expect(result.error).toBeNull();
  }
  expect(await orderNumbers(ownerClient)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test("los kilómetros menores que los últimos exigen confirmación explícita (D-30)", async () => {
  // El vehículo quedó con 1.500 km al crear la orden de prueba (antes tenía 1.000).
  expect(await lastMileage(ownerClient, ownerVehicleId)).toBe(1500);

  const unconfirmed = await createOrder(ownerClient, ownerVehicleId, 1499);
  expect(unconfirmed.error?.code).toBe("GT001");
  expect(unconfirmed.error?.details).toBe("1500");

  // Tampoco insertando directamente en la tabla.
  const direct = await ownerClient.from("work_orders").insert({
    workshop_id: ownerWorkshopId,
    vehicle_id: ownerVehicleId,
    description: "Sin confirmar",
    mileage_km: 10,
    year: 0,
    number: 0,
  });
  expect(direct.error?.code).toBe("GT001");

  // Ni el vehículo ni el contador cambian.
  expect(await lastMileage(ownerClient, ownerVehicleId)).toBe(1500);
  expect(await orderNumbers(ownerClient)).toEqual([1]);

  // Con confirmación se guarda, queda registrada y el vehículo toma los kilómetros nuevos.
  const confirmed = await createOrder(ownerClient, ownerVehicleId, 1499, true);
  expect(confirmed.error).toBeNull();
  expect(await lastMileage(ownerClient, ownerVehicleId)).toBe(1499);

  // Los mismos kilómetros o más no necesitan confirmación; si se envía, no se guarda.
  const same = await createOrder(ownerClient, ownerVehicleId, 1499, true);
  expect(same.error).toBeNull();
  const more = await createOrder(ownerClient, ownerVehicleId, 2000);
  expect(more.error).toBeNull();
  expect(await lastMileage(ownerClient, ownerVehicleId)).toBe(2000);

  const { data } = await ownerClient
    .from("work_orders")
    .select("number, mileage_km, lower_mileage_confirmed")
    .order("number");
  expect(data).toEqual([
    { number: 1, mileage_km: 1500, lower_mileage_confirmed: false },
    { number: 2, mileage_km: 1499, lower_mileage_confirmed: true },
    { number: 3, mileage_km: 1499, lower_mileage_confirmed: false },
    { number: 4, mileage_km: 2000, lower_mileage_confirmed: false },
  ]);

  // Un vehículo sin kilometraje previo admite cualquier valor sin confirmar.
  const fresh = await createOrder(intruderClient, intruderVehicleId, 0);
  expect(fresh.error).toBeNull();
  expect(await lastMileage(intruderClient, intruderVehicleId)).toBe(0);
});

test("la base de datos valida los datos de la orden", async () => {
  for (const [description, mileage] of [
    ["", 2000],
    ["   ", 2000],
    ["a".repeat(2001), 2000],
    ["Válida", -1],
    ["Válida", 10_000_000],
  ] as const) {
    const { error } = await ownerClient.rpc("create_work_order", {
      target_vehicle_id: ownerVehicleId,
      order_description: description,
      order_mileage_km: mileage,
      confirm_lower_mileage: true,
    });
    expect(error?.code, `${description.slice(0, 10)} / ${mileage}`).toBe("23514");
  }

  const fractional = await createOrder(ownerClient, ownerVehicleId, 2000.5);
  expect(fractional.error?.code).toBe("22P02");

  const longest = await ownerClient.rpc("create_work_order", {
    target_vehicle_id: ownerVehicleId,
    order_description: "a".repeat(2000),
    order_mileage_km: 9_999_999,
  });
  expect(longest.error).toBeNull();

  // Los tipos exigen la descripción; se fuerza un nulo para comprobar que también la base de datos.
  const withoutDescription = {
    workshop_id: ownerWorkshopId,
    vehicle_id: ownerVehicleId,
    mileage_km: 9_999_999,
    description: null,
  };
  const missing = await ownerClient
    .from("work_orders")
    .insert(withoutDescription as unknown as TablesInsert<"work_orders">);
  expect(missing.error?.code).toBe("23502");
});

test("la base de datos valida las líneas: cantidades y horas mayores que cero con 2 decimales como mucho", async () => {
  for (const values of [
    { quantity_hundredths: 0 },
    { quantity_hundredths: -50 },
    { quantity_hundredths: 1_000_000 },
    { unit_price_cents: -1 },
    { unit_price_cents: 100_000_000 },
    { description: "" },
    { description: "   " },
    { description: "a".repeat(201) },
    // La mano de obra no lleva referencia.
    { reference: "REF-1" },
  ]) {
    const { error } = await ownerClient.from("work_order_lines").update(values).eq("id", lineId);
    expect(error?.code, JSON.stringify(values)).toBe("23514");
  }

  // Horas o cantidad con más de 2 decimales (en centésimas, un número no entero) o importes con
  // fracciones de céntimo: no se pueden guardar.
  for (const values of [{ quantity_hundredths: 12.5 }, { unit_price_cents: 10.5 }]) {
    const { error } = await ownerClient.from("work_order_lines").update(values).eq("id", lineId);
    expect(error?.code, JSON.stringify(values)).toBe("22P02");
  }

  const part = await ownerClient
    .from("work_order_lines")
    .insert({
      kind: "part",
      description: "Aceite 5W30",
      reference: "a".repeat(60),
      quantity_hundredths: 450,
      unit_price_cents: 0,
      workshop_id: ownerWorkshopId,
      work_order_id: orderId,
    })
    .select("id")
    .single();
  expect(part.error).toBeNull();

  for (const reference of ["", "   ", "a".repeat(61)]) {
    const { error } = await ownerClient
      .from("work_order_lines")
      .update({ reference })
      .eq("id", part.data?.id ?? "");
    expect(error?.code, reference).toBe("23514");
  }

  const limits = await ownerClient
    .from("work_order_lines")
    .update({ quantity_hundredths: 999_999, unit_price_cents: 99_999_999, reference: null })
    .eq("id", part.data?.id ?? "");
  expect(limits.error).toBeNull();

  const unknownKind = await ownerClient
    .from("work_order_lines")
    .update({ kind: "otro" } as unknown as TablesUpdate<"work_order_lines">)
    .eq("id", lineId);
  expect(unknownKind.error?.code).toBe("22P02");
});

test("al borrar una orden se borran sus líneas", async () => {
  const removed = await ownerClient.from("work_orders").delete().eq("id", orderId).select("id");
  expect(removed.data).toEqual([{ id: orderId }]);
  const lines = await ownerClient.from("work_order_lines").select("id");
  expect(lines.data).toEqual([]);
});
