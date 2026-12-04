import { expect, test } from "@playwright/test";
import {
  countDemoWorkOrdersByStatus,
  DEMO_CUSTOMERS,
  DEMO_VEHICLES,
  DEMO_WORK_ORDERS,
  DEMO_WORKSHOP,
} from "../src/lib/demo-seed";
import type { Enums } from "../src/lib/supabase/types";
import {
  deleteDemoUser,
  findDemoUser,
  localDemoEnv,
  randomDemoCredentials,
  runDemoSeed,
} from "./support/demo-seed";
import {
  adminClient,
  createTestUser,
  deleteTestUser,
  randomPassword,
  signedInClient,
  type TestUser,
} from "./support/users";
import { createWorkshop, PATH_TO_STATUS } from "./support/workshops";

/**
 * `npm run demo:seed` (issue #8), siempre contra Supabase local (decisión 0004).
 * Las credenciales del usuario de demo se generan en cada prueba.
 */

const STATUSES: Enums<"work_order_status">[] = [
  "quoted",
  "approved",
  "rejected",
  "in_progress",
  "ready",
  "delivered",
];

/** Cuántos clientes, vehículos y órdenes (por estado) tiene el taller. */
async function workshopTotals(workshopId: string) {
  const admin = adminClient();
  const count = async (table: "customers" | "vehicles" | "work_orders" | "work_order_lines") => {
    const { count: total, error } = await admin
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId);
    if (error || total === null) {
      throw new Error(`No se ha podido contar ${table}: ${error?.message}`);
    }
    return total;
  };
  const byStatus: Partial<Record<Enums<"work_order_status">, number>> = {};
  for (const status of STATUSES) {
    const { count: total, error } = await admin
      .from("work_orders")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .eq("status", status);
    if (error || total === null) {
      throw new Error(`No se han podido contar las órdenes: ${error?.message}`);
    }
    byStatus[status] = total;
  }
  return {
    customers: await count("customers"),
    vehicles: await count("vehicles"),
    workOrders: await count("work_orders"),
    lines: await count("work_order_lines"),
    byStatus,
  };
}

async function workshopOf(userId: string) {
  const { data, error } = await adminClient()
    .from("workshops")
    .select("id, name, tax_id, address, phone, email, default_hourly_rate_cents")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) {
    throw new Error(`No se ha podido leer el taller: ${error.message}`);
  }
  return data;
}

test("sin variables de entorno se detiene y dice cuáles faltan", async () => {
  const run = await runDemoSeed({});
  expect(run.code).toBe(1);
  expect(run.stderr).toContain(
    "Faltan variables de entorno: SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_USER_EMAIL, DEMO_USER_PASSWORD.",
  );
  expect(run.stdout).toBe("");
});

test("con una URL no local y sin confirmación se detiene sin crear nada", async () => {
  const credentials = randomDemoCredentials();
  const remote = "https://demo-no-local.example.com";
  const run = await runDemoSeed({
    ...localDemoEnv(credentials),
    SUPABASE_URL: remote,
    // Clave inventada en la prueba: el script se detiene antes de usarla.
    SUPABASE_SECRET_KEY: randomPassword(),
  });
  expect(run.code).toBe(1);
  expect(run.stderr).toContain(`el destino no es Supabase local, es ${remote}`);
  expect(run.stderr).toContain(`--confirmar-destino=${remote}`);
  expect(run.stdout).toBe("");

  // Con la confirmación de otro destino, tampoco.
  const wrong = await runDemoSeed(
    { ...localDemoEnv(credentials), SUPABASE_URL: remote, SUPABASE_SECRET_KEY: randomPassword() },
    ["--confirmar-destino=https://otro.example.com"],
  );
  expect(wrong.code).toBe(1);
  expect(wrong.stderr).toContain("no coincide con el destino");
  expect(await findDemoUser(credentials)).toBeNull();
});

test("carga la demo, no la duplica y --recrear rehace solo el usuario de demo", async () => {
  test.slow();
  const credentials = randomDemoCredentials();
  let other: TestUser | null = null;
  try {
    const first = await runDemoSeed(localDemoEnv(credentials));
    expect(first.stderr).toBe("");
    expect(first.code).toBe(0);
    expect(first.stdout).toContain("Destino: Supabase local");
    // Ni el email ni la contraseña salen por pantalla.
    expect(first.stdout).not.toContain(credentials.email);
    expect(first.stdout).not.toContain(credentials.password);

    // Usuario con el email confirmado.
    const user = await findDemoUser(credentials);
    if (!user) {
      throw new Error("El script no ha creado el usuario de demo.");
    }
    const { data: authUser } = await adminClient().auth.admin.getUserById(user.id);
    expect(authUser.user?.email_confirmed_at).toBeTruthy();
    // Lleva la marca de usuario de demo, la única que permite a --recrear borrarlo.
    expect(authUser.user?.app_metadata.demo).toBe(true);

    // «Taller Demo» con todos sus datos de contacto.
    const workshop = await workshopOf(user.id);
    expect(workshop).toEqual({
      id: expect.any(String),
      name: "Taller Demo",
      tax_id: DEMO_WORKSHOP.tax_id,
      address: DEMO_WORKSHOP.address,
      phone: DEMO_WORKSHOP.phone,
      email: DEMO_WORKSHOP.email,
      default_hourly_rate_cents: DEMO_WORKSHOP.default_hourly_rate_cents,
    });
    if (!workshop) {
      return;
    }

    // Clientes, vehículos y órdenes en los seis estados.
    const totals = await workshopTotals(workshop.id);
    expect(totals.customers).toBe(DEMO_CUSTOMERS.length);
    expect(totals.vehicles).toBe(DEMO_VEHICLES.length);
    expect(totals.workOrders).toBe(DEMO_WORK_ORDERS.length);
    expect(totals.byStatus).toEqual(countDemoWorkOrdersByStatus(DEMO_WORK_ORDERS));
    for (const status of STATUSES) {
      expect(totals.byStatus[status], status).toBeGreaterThan(0);
    }

    // Numeración correlativa por fecha de alta (D-33), con líneas, y el historial de cada
    // orden es el camino de D-28 hasta su estado, en orden y sin fechas futuras.
    const { data: orders, error } = await adminClient()
      .from("work_orders")
      .select(
        "number, status, created_at, lines:work_order_lines(id), changes:work_order_status_changes(status, changed_at)",
      )
      .eq("workshop_id", workshop.id)
      .order("created_at");
    if (error) {
      throw new Error(`No se han podido leer las órdenes: ${error.message}`);
    }
    expect(orders.map((order) => order.number)).toEqual(orders.map((_, index) => index + 1));
    const now = Date.now();
    for (const order of orders) {
      expect(order.lines.length).toBeGreaterThan(0);
      const changes = [...order.changes].sort(
        (a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at),
      );
      expect(changes.map((change) => change.status)).toEqual([
        "quoted",
        ...PATH_TO_STATUS[order.status],
      ]);
      expect(Date.parse(changes[0]?.changed_at ?? "")).toBe(Date.parse(order.created_at));
      for (const change of changes) {
        expect(Date.parse(change.changed_at)).toBeLessThanOrEqual(now);
      }
    }
    // Fechas repartidas en las últimas semanas.
    const oldest = Date.parse(orders[0]?.created_at ?? "");
    expect(now - oldest).toBeGreaterThan(14 * 24 * 60 * 60 * 1000);

    // El usuario de demo entra con su contraseña y, con RLS, solo ve su taller.
    const client = await signedInClient(user);
    const visible = await client.from("workshops").select("name");
    expect(visible.data).toEqual([{ name: "Taller Demo" }]);

    // Segunda ejecución: se detiene con un aviso y no duplica nada.
    const second = await runDemoSeed(localDemoEnv(credentials));
    expect(second.code).toBe(1);
    expect(second.stderr).toContain("El usuario de demo ya existe");
    expect(second.stderr).toContain("--recrear");
    expect((await findDemoUser(credentials))?.id).toBe(user.id);
    expect(await workshopTotals(workshop.id)).toEqual(totals);

    // Otro usuario con su taller, que --recrear no puede tocar.
    other = await createTestUser();
    const otherWorkshopId = await createWorkshop(await signedInClient(other), other, "Otro taller");

    // --recrear (con --local, que toma URL y clave de Supabase local) borra solo al usuario de
    // demo, con su taller, y lo vuelve a crear con los mismos datos.
    const again = await runDemoSeed(
      { DEMO_USER_EMAIL: credentials.email, DEMO_USER_PASSWORD: credentials.password },
      ["--local", "--recrear"],
    );
    expect(again.stderr).toBe("");
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("Usuario de demo anterior borrado");
    const recreated = await findDemoUser(credentials);
    expect(recreated?.id).toBeDefined();
    expect(recreated?.id).not.toBe(user.id);
    expect(await workshopOf(user.id)).toBeNull();
    const recreatedWorkshop = await workshopOf(recreated?.id ?? "");
    expect(recreatedWorkshop?.name).toBe("Taller Demo");
    expect(await workshopTotals(recreatedWorkshop?.id ?? "")).toEqual(totals);

    const otherUser = await adminClient().auth.admin.getUserById(other.id);
    expect(otherUser.data.user?.id).toBe(other.id);
    expect((await workshopOf(other.id))?.id).toBe(otherWorkshopId);
  } finally {
    await deleteDemoUser(credentials);
    if (other) {
      await deleteTestUser(other);
    }
  }
});

test("un usuario real con el email de demo no se toca, ni con --recrear", async () => {
  test.slow();
  const real = await createTestUser();
  try {
    const client = await signedInClient(real);
    const workshopId = await createWorkshop(client, real, "Taller real");
    const customer = await client
      .from("customers")
      .insert({ workshop_id: workshopId, name: "Cliente real", phone: "612345678" })
      .select("id")
      .single();
    if (customer.error) {
      throw new Error(`No se ha podido crear el cliente de prueba: ${customer.error.message}`);
    }
    const before = await workshopTotals(workshopId);
    const credentials = { email: real.email, password: randomPassword() };

    for (const args of [[], ["--recrear"], ["--local", "--recrear"]]) {
      const run = await runDemoSeed(
        args.includes("--local")
          ? { DEMO_USER_EMAIL: credentials.email, DEMO_USER_PASSWORD: credentials.password }
          : localDemoEnv(credentials),
        args,
      );
      expect(run.code, args.join(" ")).toBe(1);
      expect(run.stderr).toContain("no es el usuario de demo: no se toca");
      expect(run.stdout).not.toContain("borrado");

      // El usuario, su contraseña, su taller y sus datos siguen igual.
      const { data } = await adminClient().auth.admin.getUserById(real.id);
      expect(data.user?.id).toBe(real.id);
      expect(data.user?.app_metadata.demo).toBeUndefined();
      expect(await workshopOf(real.id)).toMatchObject({ id: workshopId, name: "Taller real" });
      expect(await workshopTotals(workshopId)).toEqual(before);
      await signedInClient(real);
    }
  } finally {
    await deleteTestUser(real);
  }
});
