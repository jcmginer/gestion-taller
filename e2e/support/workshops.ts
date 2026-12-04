import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums, TablesInsert, TablesUpdate } from "../../src/lib/supabase/types";
import { signedInClient, type TestUser } from "./users";

export type SeedCustomer = Omit<TablesInsert<"customers">, "workshop_id">;

/** Crea el taller del usuario de prueba con su propia sesión (lo que haría la app al primer acceso). */
export async function createWorkshop(
  client: SupabaseClient<Database>,
  user: TestUser,
  name = "Mi taller",
): Promise<string> {
  const { data, error } = await client
    .from("workshops")
    .insert({ owner_id: user.id, name })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`No se ha podido crear el taller de prueba: ${error?.message}`);
  }
  return data.id;
}

/**
 * Prepara el taller del usuario con los clientes indicados, usando su sesión (RLS incluido).
 * Devuelve los identificadores en el mismo orden.
 */
export async function seedCustomers(user: TestUser, customers: SeedCustomer[]): Promise<string[]> {
  const client = await signedInClient(user);
  const workshopId = await createWorkshop(client, user);
  if (customers.length === 0) {
    return [];
  }
  const { data, error } = await client
    .from("customers")
    .insert(customers.map((customer) => ({ ...customer, workshop_id: workshopId })))
    .select("id");
  if (error || !data) {
    throw new Error(`No se han podido crear los clientes de prueba: ${error?.message}`);
  }
  return data.map((row) => row.id);
}

export type SeedVehicle = Omit<TablesInsert<"vehicles">, "workshop_id">;

/**
 * Añade vehículos a clientes del taller del usuario (ya creado con `seedCustomers`),
 * usando su sesión (RLS incluido). Devuelve los identificadores en el mismo orden.
 */
export async function seedVehicles(user: TestUser, vehicles: SeedVehicle[]): Promise<string[]> {
  const client = await signedInClient(user);
  const workshop = await client.from("workshops").select("id").eq("owner_id", user.id).single();
  if (workshop.error || !workshop.data) {
    throw new Error(`No se ha encontrado el taller de prueba: ${workshop.error?.message}`);
  }
  const { data, error } = await client
    .from("vehicles")
    .insert(vehicles.map((vehicle) => ({ ...vehicle, workshop_id: workshop.data.id })))
    .select("id");
  if (error || !data) {
    throw new Error(`No se han podido crear los vehículos de prueba: ${error?.message}`);
  }
  return data.map((row) => row.id);
}

/** Cambia el precio por hora del taller del usuario (ya creado), con su sesión. */
export async function setHourlyRate(user: TestUser, cents: number | null): Promise<void> {
  const client = await signedInClient(user);
  const { error } = await client
    .from("workshops")
    .update({ default_hourly_rate_cents: cents })
    .eq("owner_id", user.id);
  if (error) {
    throw new Error(`No se ha podido fijar el precio por hora de prueba: ${error.message}`);
  }
}

/** Cambia datos del taller del usuario (ya creado), con su sesión (RLS incluido). */
export async function updateWorkshop(
  user: TestUser,
  values: Pick<TablesUpdate<"workshops">, "name" | "tax_id" | "address" | "phone" | "email">,
): Promise<void> {
  const client = await signedInClient(user);
  const { error } = await client.from("workshops").update(values).eq("owner_id", user.id);
  if (error) {
    throw new Error(`No se han podido cambiar los datos del taller de prueba: ${error.message}`);
  }
}

export type SeedWorkOrderLine = Omit<
  TablesInsert<"work_order_lines">,
  "workshop_id" | "work_order_id"
>;

export type SeedWorkOrder = {
  vehicleId: string;
  description?: string;
  mileageKm: number;
  confirmLowerMileage?: boolean;
  lines?: SeedWorkOrderLine[];
};

/**
 * Abre órdenes (una tras otra, para que su número siga el orden de la lista) con sus líneas
 * en el taller del usuario, usando su sesión (RLS incluido). Devuelve los identificadores.
 */
export async function seedWorkOrders(user: TestUser, orders: SeedWorkOrder[]): Promise<string[]> {
  const client = await signedInClient(user);
  const ids: string[] = [];
  for (const order of orders) {
    const { data: orderId, error } = await client.rpc("create_work_order", {
      target_vehicle_id: order.vehicleId,
      order_description: order.description ?? "Revisión general",
      order_mileage_km: order.mileageKm,
      confirm_lower_mileage: order.confirmLowerMileage ?? false,
    });
    if (error || !orderId) {
      throw new Error(`No se ha podido crear la orden de prueba: ${error?.message}`);
    }
    if (order.lines && order.lines.length > 0) {
      const workshop = await client
        .from("work_orders")
        .select("workshop_id")
        .eq("id", orderId)
        .single();
      if (workshop.error) {
        throw new Error(`No se ha encontrado la orden de prueba: ${workshop.error.message}`);
      }
      const lines = await client.from("work_order_lines").insert(
        order.lines.map((line) => ({
          ...line,
          workshop_id: workshop.data.workshop_id,
          work_order_id: orderId,
        })),
      );
      if (lines.error) {
        throw new Error(`No se han podido crear las líneas de prueba: ${lines.error.message}`);
      }
    }
    ids.push(orderId);
  }
  return ids;
}

/**
 * Camino de estados (D-28) para llevar una orden recién abierta (presupuestada) a cada estado.
 * Es la definición de D-28 escrita a mano, para no depender de la tabla de src/lib/ que se prueba.
 */
export const PATH_TO_STATUS: Record<Enums<"work_order_status">, Enums<"work_order_status">[]> = {
  quoted: [],
  approved: ["approved"],
  rejected: ["rejected"],
  in_progress: ["approved", "in_progress"],
  ready: ["approved", "in_progress", "ready"],
  delivered: ["approved", "in_progress", "ready", "delivered"],
};

/**
 * Lleva una orden presupuestada al estado indicado por el camino de D-28, con la función de la
 * base de datos que usa la app y la sesión del cliente dado.
 */
export async function moveWorkOrderTo(
  client: SupabaseClient<Database>,
  orderId: string,
  status: Enums<"work_order_status">,
): Promise<void> {
  let from: Enums<"work_order_status"> = "quoted";
  for (const to of PATH_TO_STATUS[status]) {
    const { error } = await client.rpc("change_work_order_status", {
      target_order_id: orderId,
      from_status: from,
      to_status: to,
    });
    if (error) {
      throw new Error(`No se ha podido pasar la orden de prueba a «${to}»: ${error.message}`);
    }
    from = to;
  }
}
