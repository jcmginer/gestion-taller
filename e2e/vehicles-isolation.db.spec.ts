import { expect, test } from "@playwright/test";
import type { TablesInsert } from "../src/lib/supabase/types";
import { createWorkshop } from "./support/workshops";
import {
  anonymousClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "./support/users";

/**
 * D-07: un taller no puede leer, crear, modificar, borrar ni buscar los vehículos de otro,
 * ni vincular un vehículo a un cliente de otro taller.
 * D-15 y D-26: las reglas de los vehículos también las impone la base de datos.
 * Se prueba directamente contra la API de Supabase local con la sesión de cada usuario.
 */
let owner: TestUser;
let intruder: TestUser;
let ownerWorkshopId: string;
let intruderWorkshopId: string;
let ownerCustomerId: string;
let intruderCustomerId: string;
let vehicleId: string;

const VEHICLE = { plate: "1234BCD", make: "Seat", model: "Ibiza" };

async function createCustomer(user: TestUser, workshopId: string, name: string): Promise<string> {
  const client = await signedInClient(user);
  const { data, error } = await client
    .from("customers")
    .insert({ name, phone: "612345678", workshop_id: workshopId })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`No se ha podido crear el cliente de prueba: ${error?.message}`);
  }
  return data.id;
}

test.beforeEach(async () => {
  owner = await createTestUser();
  intruder = await createTestUser();

  const ownerClient = await signedInClient(owner);
  ownerWorkshopId = await createWorkshop(ownerClient, owner, "Taller del propietario");
  intruderWorkshopId = await createWorkshop(
    await signedInClient(intruder),
    intruder,
    "Otro taller",
  );
  ownerCustomerId = await createCustomer(owner, ownerWorkshopId, "Ana García");
  intruderCustomerId = await createCustomer(intruder, intruderWorkshopId, "Cliente del intruso");

  const { data, error } = await ownerClient
    .from("vehicles")
    .insert({ ...VEHICLE, workshop_id: ownerWorkshopId, customer_id: ownerCustomerId })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`No se ha podido crear el vehículo de prueba: ${error?.message}`);
  }
  vehicleId = data.id;
});

test.afterEach(async () => {
  await deleteTestUser(owner);
  await deleteTestUser(intruder);
});

test("un taller no ve ni encuentra los vehículos de otro", async () => {
  const intruderClient = await signedInClient(intruder);

  const all = await intruderClient.from("vehicles").select("id");
  expect(all.error).toBeNull();
  expect(all.data).toEqual([]);

  const byId = await intruderClient.from("vehicles").select("id").eq("id", vehicleId);
  expect(byId.data).toEqual([]);

  const search = await intruderClient.rpc("search_vehicles", { plate_term: "1234" });
  expect(search.error).toBeNull();
  expect(search.data).toEqual([]);

  const searchAll = await intruderClient.rpc("search_vehicles", {});
  expect(searchAll.data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const own = await ownerClient.from("vehicles").select("id, plate");
  expect(own.data).toEqual([{ id: vehicleId, plate: VEHICLE.plate }]);
});

test("no se puede crear un vehículo en el taller de otro", async () => {
  const intruderClient = await signedInClient(intruder);

  const { error } = await intruderClient.from("vehicles").insert({
    plate: "5678XYZ",
    make: "Ford",
    model: "Focus",
    workshop_id: ownerWorkshopId,
    customer_id: ownerCustomerId,
  });
  expect(error?.code).toBe("42501");
});

test("no se puede vincular un vehículo a un cliente de otro taller", async () => {
  const intruderClient = await signedInClient(intruder);

  // Alta en el taller propio con el cliente de otro taller (cuyo id conoce el intruso).
  const insert = await intruderClient.from("vehicles").insert({
    plate: "5678XYZ",
    make: "Ford",
    model: "Focus",
    workshop_id: intruderWorkshopId,
    customer_id: ownerCustomerId,
  });
  expect(insert.error?.code).toBe("23503");

  // Pasar un vehículo propio a un cliente de otro taller.
  const ownerClient = await signedInClient(owner);
  const relink = await ownerClient
    .from("vehicles")
    .update({ customer_id: intruderCustomerId })
    .eq("id", vehicleId);
  expect(relink.error?.code).toBe("23503");

  const check = await ownerClient.from("vehicles").select("customer_id").eq("id", vehicleId);
  expect(check.data).toEqual([{ customer_id: ownerCustomerId }]);
});

test("no se puede pasar un vehículo propio al taller de otro", async () => {
  const ownerClient = await signedInClient(owner);

  const { error } = await ownerClient
    .from("vehicles")
    .update({ workshop_id: intruderWorkshopId })
    .eq("id", vehicleId);
  expect(error?.code).toBe("42501");

  // Ni aunque se cambie a la vez el cliente por uno de ese taller.
  const both = await ownerClient
    .from("vehicles")
    .update({ workshop_id: intruderWorkshopId, customer_id: intruderCustomerId })
    .eq("id", vehicleId);
  expect(both.error?.code).toBe("42501");
});

test("no se puede modificar un vehículo de otro taller", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient
    .from("vehicles")
    .update({ plate: "0000AAA" })
    .eq("id", vehicleId)
    .select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("vehicles").select("plate").eq("id", vehicleId);
  expect(check.data).toEqual([{ plate: VEHICLE.plate }]);
});

test("no se puede borrar un vehículo de otro taller", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient.from("vehicles").delete().eq("id", vehicleId).select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("vehicles").select("id").eq("id", vehicleId);
  expect(check.data).toEqual([{ id: vehicleId }]);
});

test("sin sesión no se puede leer, buscar ni crear vehículos", async () => {
  const anon = anonymousClient();

  const read = await anon.from("vehicles").select("id");
  expect(read.error?.code).toBe("42501");

  const search = await anon.rpc("search_vehicles", {});
  expect(search.error?.code).toBe("42501");

  const insert = await anon.from("vehicles").insert({
    ...VEHICLE,
    plate: "5678XYZ",
    workshop_id: ownerWorkshopId,
    customer_id: ownerCustomerId,
  });
  expect(insert.error?.code).toBe("42501");
});

test("la base de datos valida los datos del vehículo", async () => {
  const ownerClient = await signedInClient(owner);
  const nextYear = new Date().getUTCFullYear() + 1;

  for (const values of [
    { plate: "1234bcd" },
    { plate: "1234 BCD" },
    { plate: "1234-BCD" },
    { plate: "A" },
    { plate: "A".repeat(13) },
    { plate: "" },
    { plate: "1234ÑBC" },
    { make: "   " },
    { make: "a".repeat(61) },
    { model: "" },
    { model: "a".repeat(81) },
    { year: 1899 },
    { year: nextYear + 1 },
    { vin: "VSSZZZ6JZ9R01234" },
    { vin: "VSSZZZ6JZ9R01234O" },
    { vin: "vsszzz6jz9r012345" },
    { vin: "" },
    { last_mileage_km: -1 },
    { last_mileage_km: 10_000_000 },
  ]) {
    const { error } = await ownerClient.from("vehicles").update(values).eq("id", vehicleId);
    expect(error?.code, JSON.stringify(values)).toBe("23514");
  }

  const valid = await ownerClient
    .from("vehicles")
    .update({
      plate: "AB12",
      make: "a".repeat(60),
      model: "a".repeat(80),
      year: nextYear,
      vin: "VSSZZZ6JZ9R012345",
      last_mileage_km: 0,
    })
    .eq("id", vehicleId);
  expect(valid.error).toBeNull();

  const oldest = await ownerClient
    .from("vehicles")
    .update({ year: 1900, last_mileage_km: 9_999_999, vin: null })
    .eq("id", vehicleId);
  expect(oldest.error).toBeNull();

  // Los tipos exigen la matrícula y el cliente; se fuerzan nulos para comprobar que también
  // los exige la base de datos.
  const withoutPlate = {
    make: "Seat",
    model: "Ibiza",
    workshop_id: ownerWorkshopId,
    customer_id: ownerCustomerId,
    plate: null,
  };
  const missingPlate = await ownerClient
    .from("vehicles")
    .insert(withoutPlate as unknown as TablesInsert<"vehicles">);
  expect(missingPlate.error?.code).toBe("23502");

  const withoutCustomer = { ...VEHICLE, plate: "5678XYZ", workshop_id: ownerWorkshopId };
  const missingCustomer = await ownerClient
    .from("vehicles")
    .insert(withoutCustomer as unknown as TablesInsert<"vehicles">);
  expect(missingCustomer.error?.code).toBe("23502");
});

test("la matrícula es única en cada taller, pero puede repetirse en otro", async () => {
  const ownerClient = await signedInClient(owner);

  const duplicate = await ownerClient.from("vehicles").insert({
    ...VEHICLE,
    workshop_id: ownerWorkshopId,
    customer_id: ownerCustomerId,
  });
  expect(duplicate.error?.code).toBe("23505");

  const intruderClient = await signedInClient(intruder);
  const sameInOther = await intruderClient.from("vehicles").insert({
    ...VEHICLE,
    workshop_id: intruderWorkshopId,
    customer_id: intruderCustomerId,
  });
  expect(sameInOther.error).toBeNull();
});

test("la búsqueda filtra por matrícula parcial, normaliza lo escrito y no admite comodines", async () => {
  const ownerClient = await signedInClient(owner);
  const seeded = await ownerClient.from("vehicles").insert(
    [
      { plate: "M5678AB", make: "Renault", model: "Clio" },
      { plate: "9934BCF", make: "Ford", model: "Focus" },
    ].map((vehicle) => ({
      ...vehicle,
      workshop_id: ownerWorkshopId,
      customer_id: ownerCustomerId,
    })),
  );
  expect(seeded.error).toBeNull();

  async function plates(args: { plate_term?: string }) {
    const { data, error } = await ownerClient.rpc("search_vehicles", args).select("plate");
    expect(error).toBeNull();
    return (data ?? []).map((row) => row.plate);
  }

  expect(await plates({})).toEqual(["1234BCD", "9934BCF", "M5678AB"]);
  expect(await plates({ plate_term: "" })).toEqual(["1234BCD", "9934BCF", "M5678AB"]);
  expect(await plates({ plate_term: "1234BCD" })).toEqual(["1234BCD"]);
  expect(await plates({ plate_term: "34B" })).toEqual(["1234BCD", "9934BCF"]);
  expect(await plates({ plate_term: " 34-b " })).toEqual(["1234BCD", "9934BCF"]);
  expect(await plates({ plate_term: "m.56" })).toEqual(["M5678AB"]);
  expect(await plates({ plate_term: "%" })).toEqual([]);
  expect(await plates({ plate_term: "_" })).toEqual([]);
  expect(await plates({ plate_term: "ZZZ" })).toEqual([]);
  expect(await plates({ plate_term: "1' or '1'='1" })).toEqual([]);
});
