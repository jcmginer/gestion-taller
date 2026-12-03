import "server-only";
import { customerIdSchema } from "@/lib/customers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parsePlateSearch, type VehicleInput, vehicleIdSchema } from "@/lib/vehicles";
import { requireUser } from "./auth";
import {
  PG_CHECK_VIOLATION,
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
} from "./postgres-errors";
import { getCurrentWorkshopId } from "./workshops";

/** Lo que muestra la lista de vehículos del cliente. */
export type CustomerVehicle = {
  id: string;
  plate: string;
  make: string;
  model: string;
  year: number | null;
};

/** Lo que muestra la lista (y la búsqueda) de vehículos del taller. */
export type VehicleListItem = {
  id: string;
  plate: string;
  make: string;
  model: string;
  customer: { id: string; name: string };
};

/** Lo que muestran la ficha y el formulario de edición. */
export type Vehicle = CustomerVehicle & {
  vin: string | null;
  lastMileageKm: number | null;
  customer: { id: string; name: string; phone: string };
};

export type SaveVehicleResult =
  | { ok: true; id: string }
  | {
      ok: false;
      reason: "invalid" | "duplicate_plate" | "not_found" | "customer_not_found" | "failed";
    };

const LIST_COLUMNS = "id, plate, make, model, customer:customers(id, name)";
const CUSTOMER_VEHICLE_COLUMNS = "id, plate, make, model, year";
const DETAIL_COLUMNS =
  "id, plate, make, model, year, vin, last_mileage_km, customer:customers(id, name, phone)";

/**
 * Vehículos del taller del usuario, filtrados por matrícula (completa o parcial) si hay búsqueda.
 * RLS garantiza que solo se ven los del propio taller.
 */
export async function listVehicles(query: string): Promise<VehicleListItem[]> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const plateTerm = parsePlateSearch(query);
  const { data, error } = await supabase
    .rpc("search_vehicles", plateTerm ? { plate_term: plateTerm } : {})
    .select(LIST_COLUMNS);
  if (error) {
    throw new Error("No se han podido cargar los vehículos.", { cause: error });
  }
  return data;
}

/** Vehículos de un cliente del taller del usuario, ordenados por matrícula. */
export async function listCustomerVehicles(customerId: string): Promise<CustomerVehicle[]> {
  await requireUser();
  if (!customerIdSchema.safeParse(customerId).success) {
    return [];
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select(CUSTOMER_VEHICLE_COLUMNS)
    .eq("customer_id", customerId)
    .order("plate");
  if (error) {
    throw new Error("No se han podido cargar los vehículos del cliente.", { cause: error });
  }
  return data;
}

/** Vehículo del taller del usuario, o `null` si no existe o es de otro taller. */
export async function getVehicle(id: string): Promise<Vehicle | null> {
  await requireUser();
  if (!vehicleIdSchema.safeParse(id).success) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select(DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error("No se ha podido cargar el vehículo.", { cause: error });
  }
  if (!data) {
    return null;
  }
  return {
    id: data.id,
    plate: data.plate,
    make: data.make,
    model: data.model,
    year: data.year,
    vin: data.vin,
    lastMileageKm: data.last_mileage_km,
    customer: data.customer,
  };
}

/**
 * Da de alta un vehículo de un cliente en el taller del usuario.
 * Si el cliente no existe o es de otro taller, la clave foránea compuesta
 * (cliente + taller) lo rechaza y se devuelve `customer_not_found`.
 */
export async function createVehicle(
  customerId: string,
  input: VehicleInput,
): Promise<SaveVehicleResult> {
  const workshopId = await getCurrentWorkshopId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .insert({ workshop_id: workshopId, customer_id: customerId, ...toRow(input) })
    .select("id")
    .single();
  if (error) {
    return {
      ok: false,
      reason: error.code === PG_FOREIGN_KEY_VIOLATION ? "customer_not_found" : saveError(error),
    };
  }
  return { ok: true, id: data.id };
}

/** Modifica un vehículo del taller del usuario. Si no existe o es de otro taller, no hace nada. */
export async function updateVehicle(id: string, input: VehicleInput): Promise<SaveVehicleResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update(toRow(input))
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    return { ok: false, reason: saveError(error) };
  }
  if (!data) {
    return { ok: false, reason: "not_found" };
  }
  return { ok: true, id: data.id };
}

function saveError(error: { code: string }): "invalid" | "duplicate_plate" | "failed" {
  if (error.code === PG_UNIQUE_VIOLATION) {
    return "duplicate_plate";
  }
  return error.code === PG_CHECK_VIOLATION ? "invalid" : "failed";
}

function toRow(input: VehicleInput) {
  return {
    plate: input.plate,
    make: input.make,
    model: input.model,
    year: input.year,
    vin: input.vin,
    last_mileage_km: input.mileage,
  };
}
