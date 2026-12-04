/**
 * `npm run demo:seed`: crea el usuario de prueba y su «Taller Demo» con clientes, vehículos y
 * órdenes inventados en los seis estados (issue #8).
 *
 * - Credenciales solo por variables de entorno (ver `DEMO_SEED_ENV`); nada en el repositorio.
 * - Por defecto solo contra Supabase local; otro destino hay que confirmarlo con
 *   `--confirmar-destino=<URL>` (pasos de publicación en docs/PUBLICACION.md).
 * - Si el usuario de demo ya existe, se detiene; con `--recrear` lo borra (solo a él, y en
 *   cascada su taller) y lo vuelve a crear. Solo se considera de demo el usuario con la marca
 *   `DEMO_USER_MARK` en su `app_metadata`: un usuario real con ese email no se toca nunca.
 *
 * Los datos se escriben con la sesión del propio usuario de demo, así que pasan por RLS y por
 * los triggers de la base de datos: numeración (D-33), kilómetros (D-30), transiciones con
 * `change_work_order_status` (D-28) y bloqueo de entregadas y rechazadas (D-29). Lo único que
 * se hace con la clave secreta, además de crear y borrar el usuario, es fechar el historial de
 * estados en las últimas semanas (ver docs/PUBLICACION.md).
 */
import {
  createClient,
  type PostgrestSingleResponse,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { readLocalSupabase } from "../e2e/support/local-supabase.ts";
import {
  countDemoWorkOrdersByStatus,
  decideExistingUser,
  DEMO_CUSTOMERS,
  DEMO_USER_MARK,
  DEMO_VEHICLES,
  DEMO_WORK_ORDERS,
  DEMO_WORKSHOP,
  type DemoSeedConfig,
  planDemoWorkOrders,
  readDemoSeedConfig,
  RECREATE_FLAG,
} from "../src/lib/demo-seed.ts";
import type { Database } from "../src/lib/supabase/types";

type Client = SupabaseClient<Database>;

const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Error que se muestra tal cual y detiene el script. */
class SeedError extends Error {}

function say(message: string): void {
  process.stdout.write(`${message}\n`);
}

/** Lanza un error con el mensaje dado si la operación de Supabase ha fallado. */
function checkOk(result: { error: { message: string } | null }, what: string): void {
  if (result.error) {
    throw new SeedError(`${what}: ${result.error.message}`);
  }
}

/** Como `checkOk`, y además devuelve los datos de la respuesta. */
function check<T>(result: PostgrestSingleResponse<T>, what: string): T {
  if (result.error) {
    throw new SeedError(`${what}: ${result.error.message}`);
  }
  return result.data;
}

/** Busca el usuario con el email de demo (recorre todas las páginas de usuarios). */
async function findUserByEmail(
  admin: Client,
  email: string,
): Promise<{ id: string; appMetadata: unknown } | null> {
  const perPage = 1000;
  const wanted = email.toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new SeedError(`No se ha podido consultar los usuarios: ${error.message}`);
    }
    const found = data.users.find((user) => user.email?.toLowerCase() === wanted);
    if (found) {
      return { id: found.id, appMetadata: found.app_metadata };
    }
    if (data.users.length < perPage) {
      return null;
    }
  }
}

async function createDemoUser(admin: Client, config: DemoSeedConfig): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email: config.email,
    password: config.password,
    email_confirm: true,
    // Marca que solo puede escribir la clave secreta: `--recrear` solo borra usuarios con ella.
    app_metadata: DEMO_USER_MARK,
  });
  if (error || !data.user) {
    throw new SeedError(`No se ha podido crear el usuario de demo: ${error?.message}`);
  }
  return data.user.id;
}

async function signIn(config: DemoSeedConfig): Promise<Client> {
  const client = createClient<Database>(config.supabaseUrl, config.secretKey, CLIENT_OPTIONS);
  const { error } = await client.auth.signInWithPassword({
    email: config.email,
    password: config.password,
  });
  if (error) {
    throw new SeedError(`No se ha podido entrar con el usuario de demo: ${error.message}`);
  }
  return client;
}

/** Carga el taller y sus datos con la sesión del usuario de demo (RLS y triggers incluidos). */
async function seedWorkshop(user: Client, admin: Client, userId: string): Promise<void> {
  const workshop = check(
    await user
      .from("workshops")
      .insert({ owner_id: userId, ...DEMO_WORKSHOP })
      .select("id")
      .single(),
    "No se ha podido crear el taller",
  );

  const customers = check(
    await user
      .from("customers")
      .insert(
        DEMO_CUSTOMERS.map((customer) => ({
          workshop_id: workshop.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? null,
          tax_id: customer.taxId ?? null,
          notes: customer.notes ?? null,
        })),
      )
      .select("id"),
    "No se han podido crear los clientes",
  );
  const customerIds = new Map(
    DEMO_CUSTOMERS.map((customer, index) => [customer.key, customers[index]?.id]),
  );

  const vehicles = check(
    await user
      .from("vehicles")
      .insert(
        DEMO_VEHICLES.map((vehicle) => {
          const customerId = customerIds.get(vehicle.customerKey);
          if (!customerId) {
            throw new SeedError(`El vehículo ${vehicle.plate} no tiene cliente en la demo.`);
          }
          return {
            workshop_id: workshop.id,
            customer_id: customerId,
            plate: vehicle.plate,
            make: vehicle.make,
            model: vehicle.model,
            year: vehicle.year,
          };
        }),
      )
      .select("id"),
    "No se han podido crear los vehículos",
  );
  const vehicleIds = new Map(
    DEMO_VEHICLES.map((vehicle, index) => [vehicle.key, vehicles[index]?.id]),
  );

  // Una a una y por fecha de alta: el número correlativo sigue el calendario (D-33) y cada
  // orden de un vehículo lleva más kilómetros que la anterior (D-30).
  for (const order of planDemoWorkOrders(new Date())) {
    const vehicleId = vehicleIds.get(order.vehicleKey);
    const [opening, ...changes] = order.history;
    if (!vehicleId || !opening) {
      throw new SeedError(`La orden «${order.description}» no tiene vehículo o alta en la demo.`);
    }
    // El alta se fecha con created_at; los triggers comprueban los kilómetros, asignan el
    // número, actualizan el vehículo y registran el alta en el historial con esa fecha.
    const created = check(
      await user
        .from("work_orders")
        .insert({
          workshop_id: workshop.id,
          vehicle_id: vehicleId,
          description: order.description,
          mileage_km: order.mileageKm,
          created_at: opening.at.toISOString(),
          // El año y el número los asigna siempre el trigger (D-33): lo que se envíe se ignora.
          // Se mandan a 0 solo porque el tipo de la tabla los pide.
          year: 0,
          number: 0,
        })
        .select("id")
        .single(),
      `No se ha podido crear la orden «${order.description}»`,
    );

    // Las líneas, antes de cerrar la orden: entregada o rechazada ya no las admite (D-29).
    // Se fechan con el alta (un segundo entre una y otra) para que salgan en este orden.
    checkOk(
      await user.from("work_order_lines").insert(
        order.lines.map((line, index) => ({
          created_at: new Date(opening.at.getTime() + (index + 1) * 1000).toISOString(),
          workshop_id: workshop.id,
          work_order_id: created.id,
          kind: line.kind,
          description: line.description,
          reference: line.reference ?? null,
          quantity_hundredths: line.quantityHundredths,
          unit_price_cents: line.unitPriceCents,
        })),
      ),
      `No se han podido crear las líneas de la orden «${order.description}»`,
    );

    // Cada cambio de estado con la misma función que usa la app (D-28).
    let from = opening.status;
    for (const change of changes) {
      checkOk(
        await user.rpc("change_work_order_status", {
          target_order_id: created.id,
          from_status: from,
          to_status: change.status,
        }),
        `No se ha podido pasar la orden «${order.description}» a «${change.status}»`,
      );
      // El trigger registra el cambio con la hora actual; se fecha en el calendario de la demo.
      checkOk(
        await admin
          .from("work_order_status_changes")
          .update({ changed_at: change.at.toISOString() })
          .eq("work_order_id", created.id)
          .eq("status", change.status),
        `No se ha podido fechar el historial de la orden «${order.description}»`,
      );
      from = change.status;
    }
  }
}

async function main(): Promise<void> {
  const result = readDemoSeedConfig(process.env, process.argv.slice(2), readLocalSupabase);
  if (!result.ok) {
    throw new SeedError(result.error);
  }
  const config = result.config;
  say(
    config.local
      ? `Destino: Supabase local (${config.supabaseUrl}).`
      : `Destino: ${config.supabaseUrl} (NO es local; confirmado con --confirmar-destino).`,
  );

  const admin = createClient<Database>(config.supabaseUrl, config.secretKey, CLIENT_OPTIONS);
  const decision = decideExistingUser(await findUserByEmail(admin, config.email), config.recreate);
  if (decision.action === "stop") {
    throw new SeedError(decision.error);
  }
  if (decision.action === "recreate") {
    const { error } = await admin.auth.admin.deleteUser(decision.userId);
    if (error) {
      throw new SeedError(`No se ha podido borrar el usuario de demo: ${error.message}`);
    }
    say("Usuario de demo anterior borrado, con su taller y sus datos.");
  }

  const userId = await createDemoUser(admin, config);
  say("Usuario de demo creado, con el email ya confirmado.");
  try {
    await seedWorkshop(await signIn(config), admin, userId);
  } catch (error) {
    throw new SeedError(
      [
        error instanceof Error ? error.message : String(error),
        `La carga se ha quedado a medias. Corrige el problema y repite con ${RECREATE_FLAG}.`,
      ].join("\n"),
    );
  }

  const counts = countDemoWorkOrdersByStatus(DEMO_WORK_ORDERS);
  say(
    [
      `«${DEMO_WORKSHOP.name}» cargado: ${DEMO_CUSTOMERS.length} clientes, ${DEMO_VEHICLES.length} vehículos y ${DEMO_WORK_ORDERS.length} órdenes`,
      `(${counts.quoted} presupuestadas, ${counts.approved} aceptadas, ${counts.rejected} rechazadas,`,
      `${counts.in_progress} en taller, ${counts.ready} listas y ${counts.delivered} entregadas).`,
    ].join(" "),
  );
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
