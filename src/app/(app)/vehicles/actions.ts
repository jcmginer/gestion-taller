"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { customerIdSchema } from "@/lib/customers";
import { createVehicle, type SaveVehicleResult, updateVehicle } from "@/lib/data/vehicles";
import {
  type VehicleField,
  type VehicleFormValues,
  type VehicleInput,
  readVehicleFormValues,
  vehicleIdSchema,
  vehicleSchema,
} from "@/lib/vehicles";
import { checkActionSession, INVALID_FORM_MESSAGE } from "../action-session";

/** Si falla, se devuelven los valores escritos para no tener que reescribirlos. */
export type VehicleFormState =
  (ActionResult<never, VehicleField> & { values?: VehicleFormValues }) | null;

const SAVE_FAILED_MESSAGE = "No se ha podido guardar el vehículo. Inténtalo de nuevo.";
const CUSTOMER_NOT_FOUND_MESSAGE = "No se ha encontrado el cliente.";

/** Da de alta un vehículo del cliente y lleva a la ficha del vehículo. */
export async function createVehicleAction(
  customerId: string,
  _previous: VehicleFormState,
  formData: FormData,
): Promise<VehicleFormState> {
  const id = customerIdSchema.safeParse(customerId);
  if (!id.success) {
    return { ok: false, error: CUSTOMER_NOT_FOUND_MESSAGE };
  }
  return saveVehicle(formData, (input) => createVehicle(id.data, input));
}

/** Guarda los cambios de un vehículo y lleva a su ficha. */
export async function updateVehicleAction(
  vehicleId: string,
  _previous: VehicleFormState,
  formData: FormData,
): Promise<VehicleFormState> {
  const id = vehicleIdSchema.safeParse(vehicleId);
  if (!id.success) {
    return { ok: false, error: "No se ha encontrado el vehículo." };
  }
  return saveVehicle(formData, (input) => updateVehicle(id.data, input));
}

async function saveVehicle(
  formData: FormData,
  save: (input: VehicleInput) => Promise<SaveVehicleResult>,
): Promise<VehicleFormState> {
  const values = readVehicleFormValues(formData);

  // La sesión se comprueba en el servidor antes de tocar datos: nunca se fía del cliente.
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError, values };
  }

  const parsed = vehicleSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: INVALID_FORM_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }

  let result: SaveVehicleResult;
  try {
    result = await save(parsed.data);
  } catch (error) {
    // Deja pasar las redirecciones de Next.js (p. ej. a /login si la sesión ya no vale).
    unstable_rethrow(error);
    return { ok: false, error: SAVE_FAILED_MESSAGE, values };
  }

  if (!result.ok) {
    if (result.reason === "duplicate_plate") {
      return {
        ok: false,
        error: INVALID_FORM_MESSAGE,
        fieldErrors: {
          plate: [`Ya hay un vehículo con la matrícula ${parsed.data.plate} en tu taller.`],
        },
        values,
      };
    }
    const error =
      result.reason === "not_found"
        ? "No se ha encontrado el vehículo."
        : result.reason === "customer_not_found"
          ? CUSTOMER_NOT_FOUND_MESSAGE
          : result.reason === "invalid"
            ? "Los datos del vehículo no son válidos. Revísalos y vuelve a intentarlo."
            : SAVE_FAILED_MESSAGE;
    return { ok: false, error, values };
  }

  // La lista de vehículos y las fichas de clientes (con sus vehículos) cambian.
  revalidatePath("/vehicles", "layout");
  revalidatePath("/customers", "layout");
  redirect(`/vehicles/${result.id}`);
}
