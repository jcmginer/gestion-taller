import { expect, test } from "@playwright/test";
import {
  anonymousClient,
  createTestUser,
  deleteTestUser,
  signedInClient,
  type TestUser,
} from "./support/users";

/**
 * D-07: un taller no puede leer, crear, modificar ni borrar datos de otro.
 * Se prueba directamente contra la API de Supabase local con la sesión de cada usuario.
 */
let owner: TestUser;
let intruder: TestUser;
let ownerWorkshopId: string;

test.beforeEach(async () => {
  owner = await createTestUser();
  intruder = await createTestUser();

  const ownerClient = await signedInClient(owner);
  const { data, error } = await ownerClient
    .from("workshops")
    .insert({ owner_id: owner.id, name: "Taller del propietario" })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`No se ha podido crear el taller de prueba: ${error?.message}`);
  }
  ownerWorkshopId = data.id;
});

test.afterEach(async () => {
  await deleteTestUser(owner);
  await deleteTestUser(intruder);
});

test("cada usuario solo ve su propio taller", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data, error } = await intruderClient.from("workshops").select("id");
  expect(error).toBeNull();
  expect(data).toEqual([]);

  const byId = await intruderClient.from("workshops").select("id").eq("id", ownerWorkshopId);
  expect(byId.data).toEqual([]);
});

test("no se puede crear un taller a nombre de otro usuario", async () => {
  const intruderClient = await signedInClient(intruder);

  const { error } = await intruderClient
    .from("workshops")
    .insert({ owner_id: owner.id, name: "Taller ajeno" });
  expect(error?.code).toBe("42501");
});

test("no se puede modificar el taller de otro usuario", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient
    .from("workshops")
    .update({ name: "Modificado" })
    .eq("id", ownerWorkshopId)
    .select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("workshops").select("name").eq("id", ownerWorkshopId);
  expect(check.data).toEqual([{ name: "Taller del propietario" }]);
});

test("no se puede traspasar el taller propio a otro usuario", async () => {
  const ownerClient = await signedInClient(owner);

  const { error } = await ownerClient
    .from("workshops")
    .update({ owner_id: intruder.id })
    .eq("id", ownerWorkshopId);
  expect(error?.code).toBe("42501");
});

test("no se puede borrar el taller de otro usuario", async () => {
  const intruderClient = await signedInClient(intruder);

  const { data } = await intruderClient
    .from("workshops")
    .delete()
    .eq("id", ownerWorkshopId)
    .select("id");
  expect(data).toEqual([]);

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("workshops").select("id").eq("id", ownerWorkshopId);
  expect(check.data).toEqual([{ id: ownerWorkshopId }]);
});

test("un usuario solo puede tener un taller", async () => {
  const ownerClient = await signedInClient(owner);

  const { error } = await ownerClient
    .from("workshops")
    .insert({ owner_id: owner.id, name: "Segundo taller" });
  expect(error?.code).toBe("23505");
});

test("sin sesión no se puede leer ni crear talleres", async () => {
  const anon = anonymousClient();

  const read = await anon.from("workshops").select("id");
  expect(read.error?.code).toBe("42501");

  const insert = await anon.from("workshops").insert({ owner_id: owner.id });
  expect(insert.error?.code).toBe("42501");
});

test("la base de datos valida los datos del taller", async () => {
  const ownerClient = await signedInClient(owner);

  for (const values of [
    { name: "   " },
    { default_hourly_rate_cents: -1 },
    { tax_id: "b-1234567" },
  ]) {
    const { error } = await ownerClient.from("workshops").update(values).eq("id", ownerWorkshopId);
    expect(error?.code).toBe("23514");
  }

  const fractional = await ownerClient
    .from("workshops")
    .update({ default_hourly_rate_cents: 12.5 })
    .eq("id", ownerWorkshopId);
  expect(fractional.error?.code).toBe("22P02");
});
