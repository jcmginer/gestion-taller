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
 * D-07: un taller no puede leer, crear, modificar ni borrar los clientes de otro.
 * D-15: las reglas de los clientes también las impone la base de datos.
 * Se prueba directamente contra la API de Supabase local con la sesión de cada usuario.
 */
let owner: TestUser;
let intruder: TestUser;
let ownerWorkshopId: string;
let intruderWorkshopId: string;
let customerId: string;

const CUSTOMER = { name: "Ana García", phone: "612345678", email: "ana@example.com" };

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

  const { data, error } = await ownerClient
    .from("customers")
    .insert({ ...CUSTOMER, workshop_id: ownerWorkshopId })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`No se ha podido crear el cliente de prueba: ${error?.message}`);
  }
  customerId = data.id;
});

test.afterEach(async () => {
  await deleteTestUser(owner);
  await deleteTestUser(intruder);
});

test("un taller no ve los clientes de otro", async () => {
  const intruderClient = await signedInClient(intruder);

  const all = await intruderClient.from("customers").select("id");
  expect(all.error).toBeNull();
  expect(all.data).toEqual([]);

  const byId = await intruderClient.from("customers").select("id").eq("id", customerId);
  expect(byId.data).toEqual([]);

  const search = await intruderClient.rpc("search_customers", { name_term: "Ana" });
  expect(search.error).toBeNull();
  expect(search.data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const own = await ownerClient.from("customers").select("id, name");
  expect(own.data).toEqual([{ id: customerId, name: CUSTOMER.name }]);
});

test("no se puede crear un cliente en el taller de otro", async () => {
  const intruderClient = await signedInClient(intruder);

  const { error } = await intruderClient
    .from("customers")
    .insert({ name: "Intruso", phone: "698765432", workshop_id: ownerWorkshopId });
  expect(error?.code).toBe("42501");
});

test("no se puede modificar un cliente de otro taller", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient
    .from("customers")
    .update({ name: "Modificado" })
    .eq("id", customerId)
    .select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("customers").select("name").eq("id", customerId);
  expect(check.data).toEqual([{ name: CUSTOMER.name }]);
});

test("no se puede pasar un cliente propio al taller de otro", async () => {
  const ownerClient = await signedInClient(owner);

  const { error } = await ownerClient
    .from("customers")
    .update({ workshop_id: intruderWorkshopId })
    .eq("id", customerId);
  expect(error?.code).toBe("42501");
});

test("no se puede borrar un cliente de otro taller", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient
    .from("customers")
    .delete()
    .eq("id", customerId)
    .select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("customers").select("id").eq("id", customerId);
  expect(check.data).toEqual([{ id: customerId }]);
});

test("sin sesión no se puede leer, buscar ni crear clientes", async () => {
  const anon = anonymousClient();

  const read = await anon.from("customers").select("id");
  expect(read.error?.code).toBe("42501");

  const search = await anon.rpc("search_customers", {});
  expect(search.error?.code).toBe("42501");

  const insert = await anon
    .from("customers")
    .insert({ name: "Anónimo", phone: "612345678", workshop_id: ownerWorkshopId });
  expect(insert.error?.code).toBe("42501");
});

test("la base de datos valida los datos del cliente", async () => {
  const ownerClient = await signedInClient(owner);

  for (const values of [
    { name: "   " },
    { name: "a".repeat(121) },
    { phone: "512345678" },
    { phone: "61234567" },
    { phone: "+34612345678" },
    { phone: "612 345 678" },
    { email: "ana@" },
    { email: "" },
    { tax_id: "12345678A" },
    { tax_id: "12345678z" },
    { tax_id: "" },
    { notes: "   " },
    { notes: "a".repeat(2001) },
  ]) {
    const { error } = await ownerClient.from("customers").update(values).eq("id", customerId);
    expect(error?.code, JSON.stringify(values)).toBe("23514");
  }

  const valid = await ownerClient
    .from("customers")
    .update({ tax_id: "12345678Z", notes: "Cliente habitual", email: null })
    .eq("id", customerId);
  expect(valid.error).toBeNull();

  // El tipo exige el teléfono; se fuerza un nulo para comprobar que también lo exige la base de datos.
  const withoutPhone = { name: "Sin teléfono", workshop_id: ownerWorkshopId, phone: null };
  const missingPhone = await ownerClient
    .from("customers")
    .insert(withoutPhone as unknown as TablesInsert<"customers">);
  expect(missingPhone.error?.code).toBe("23502");
});

test("la búsqueda filtra por nombre o teléfono y no admite comodines", async () => {
  const ownerClient = await signedInClient(owner);
  const seeded = await ownerClient.from("customers").insert([
    { name: "Luis Pérez", phone: "912000111", workshop_id: ownerWorkshopId },
    { name: "100% Motor", phone: "698000222", workshop_id: ownerWorkshopId },
  ]);
  expect(seeded.error).toBeNull();

  async function names(args: { name_term?: string; phone_digits?: string }) {
    const { data, error } = await ownerClient.rpc("search_customers", args).select("name");
    expect(error).toBeNull();
    return (data ?? []).map((row) => row.name);
  }

  expect(await names({})).toEqual(["100% Motor", "Ana García", "Luis Pérez"]);
  expect(await names({ name_term: "gar" })).toEqual(["Ana García"]);
  expect(await names({ name_term: "PÉREZ" })).toEqual(["Luis Pérez"]);
  expect(await names({ name_term: "612 34", phone_digits: "61234" })).toEqual(["Ana García"]);
  expect(await names({ name_term: "000", phone_digits: "000" })).toEqual([
    "100% Motor",
    "Luis Pérez",
  ]);
  expect(await names({ name_term: "%" })).toEqual(["100% Motor"]);
  expect(await names({ name_term: "_" })).toEqual([]);
  expect(await names({ name_term: "zzz" })).toEqual([]);
  expect(await names({ name_term: "x", phone_digits: "6' or '1'='1" })).toEqual([]);
});
