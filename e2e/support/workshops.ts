import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesInsert } from "../../src/lib/supabase/types";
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
