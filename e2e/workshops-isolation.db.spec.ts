import { expect, test } from "@playwright/test";
import {
  adminClient,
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

  const { data, error } = await intruderClient
    .from("workshops")
    .delete()
    .eq("id", ownerWorkshopId)
    .select("id");
  expect(error?.code).toBe("42501");
  expect(data).toBeNull();

  const ownerClient = await signedInClient(owner);
  const check = await ownerClient.from("workshops").select("id").eq("id", ownerWorkshopId);
  expect(check.data).toEqual([{ id: ownerWorkshopId }]);
});

test("nadie puede borrar talleres, ni siquiera el suyo propio", async () => {
  // Las órdenes son documentos que el taller tiene que conservar: el taller no se borra.
  const ownerClient = await signedInClient(owner);

  const own = await ownerClient.from("workshops").delete().eq("id", ownerWorkshopId).select("id");
  expect(own.error?.code).toBe("42501");
  expect(own.data).toBeNull();

  // Tampoco filtrando por dueño (borrar «todos los suyos»).
  const all = await ownerClient.from("workshops").delete().eq("owner_id", owner.id);
  expect(all.error?.code).toBe("42501");

  const check = await ownerClient.from("workshops").select("id").eq("id", ownerWorkshopId);
  expect(check.error).toBeNull();
  expect(check.data).toEqual([{ id: ownerWorkshopId }]);

  // Sin sesión, tampoco.
  const anon = await anonymousClient().from("workshops").delete().eq("id", ownerWorkshopId);
  expect(anon.error?.code).toBe("42501");
  const stillThere = await adminClient().from("workshops").select("id").eq("id", ownerWorkshopId);
  expect(stillThere.data).toEqual([{ id: ownerWorkshopId }]);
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
    { default_hourly_rate_cents: 100_000_000 },
    { tax_id: "b-1234567" },
    // Formato correcto pero letra o dígito de control mal: como en los clientes.
    { tax_id: "B12345675" },
    { tax_id: "12345678A" },
    { address: "   " },
    { address: "a".repeat(201) },
    { phone: "512345678" },
    { phone: "612 345 678" },
    { phone: "+34612345678" },
    { email: "taller@" },
    { email: `${"a".repeat(250)}@example.com` },
  ]) {
    const { error } = await ownerClient.from("workshops").update(values).eq("id", ownerWorkshopId);
    expect(error?.code).toBe("23514");
  }

  // Un CIF, un NIF o un NIE con su control correcto se aceptan, y vaciarlo también.
  for (const taxId of ["B12345674", "12345678Z", "X1234567L", null]) {
    const { data, error } = await ownerClient
      .from("workshops")
      .update({ tax_id: taxId })
      .eq("id", ownerWorkshopId)
      .select("tax_id");
    expect(error, String(taxId)).toBeNull();
    expect(data).toEqual([{ tax_id: taxId }]);
  }

  const fractional = await ownerClient
    .from("workshops")
    .update({ default_hourly_rate_cents: 12.5 })
    .eq("id", ownerWorkshopId);
  expect(fractional.error?.code).toBe("22P02");
});

test("el precio por hora es opcional y solo lo cambia el dueño del taller", async () => {
  const ownerClient = await signedInClient(owner);

  // Un taller nuevo empieza sin precio por hora.
  const initial = await ownerClient
    .from("workshops")
    .select("default_hourly_rate_cents")
    .eq("id", ownerWorkshopId);
  expect(initial.data).toEqual([{ default_hourly_rate_cents: null }]);

  for (const cents of [4550, 0, 99_999_999, null]) {
    const { data, error } = await ownerClient
      .from("workshops")
      .update({ default_hourly_rate_cents: cents })
      .eq("id", ownerWorkshopId)
      .select("default_hourly_rate_cents");
    expect(error).toBeNull();
    expect(data).toEqual([{ default_hourly_rate_cents: cents }]);
  }

  const reset = await ownerClient
    .from("workshops")
    .update({ default_hourly_rate_cents: 4500 })
    .eq("id", ownerWorkshopId);
  expect(reset.error).toBeNull();

  // Otro usuario ni lo ve ni lo cambia.
  const intruderClient = await signedInClient(intruder);
  const read = await intruderClient
    .from("workshops")
    .select("default_hourly_rate_cents")
    .eq("id", ownerWorkshopId);
  expect(read.data).toEqual([]);

  const changed = await intruderClient
    .from("workshops")
    .update({ default_hourly_rate_cents: 1 })
    .eq("id", ownerWorkshopId)
    .select("id");
  expect(changed.data).toEqual([]);

  const check = await ownerClient
    .from("workshops")
    .select("default_hourly_rate_cents")
    .eq("id", ownerWorkshopId);
  expect(check.data).toEqual([{ default_hourly_rate_cents: 4500 }]);
});

test("los datos de contacto son opcionales y solo los ve y cambia el dueño del taller", async () => {
  const ownerClient = await signedInClient(owner);

  // Un taller nuevo empieza sin datos de contacto.
  const initial = await ownerClient
    .from("workshops")
    .select("address, phone, email")
    .eq("id", ownerWorkshopId);
  expect(initial.data).toEqual([{ address: null, phone: null, email: null }]);

  const contact = {
    address: "a".repeat(200),
    phone: "961234567",
    email: "taller@example.com",
  };
  const saved = await ownerClient
    .from("workshops")
    .update(contact)
    .eq("id", ownerWorkshopId)
    .select("address, phone, email");
  expect(saved.error).toBeNull();
  expect(saved.data).toEqual([contact]);

  // Otro usuario ni los ve ni los cambia.
  const intruderClient = await signedInClient(intruder);
  const read = await intruderClient
    .from("workshops")
    .select("address, phone, email")
    .eq("id", ownerWorkshopId);
  expect(read.data).toEqual([]);

  const changed = await intruderClient
    .from("workshops")
    .update({ address: "Calle Ajena 9", phone: "612345678", email: "intruso@example.com" })
    .eq("id", ownerWorkshopId)
    .select("id");
  expect(changed.data).toEqual([]);

  const check = await ownerClient
    .from("workshops")
    .select("address, phone, email")
    .eq("id", ownerWorkshopId);
  expect(check.data).toEqual([contact]);

  // Se pueden vaciar.
  const cleared = await ownerClient
    .from("workshops")
    .update({ address: null, phone: null, email: null })
    .eq("id", ownerWorkshopId)
    .select("address, phone, email");
  expect(cleared.data).toEqual([{ address: null, phone: null, email: null }]);
});
