"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import {
  type CustomerField,
  type CustomerFormValues,
  type CustomerInput,
  customerIdSchema,
  customerSchema,
  readCustomerFormValues,
} from "@/lib/customers";
import { type CurrentUser, getSessionUser } from "@/lib/data/auth";
import { createCustomer, type SaveCustomerResult, updateCustomer } from "@/lib/data/customers";

/** Si falla, se devuelven los valores escritos para no tener que reescribirlos. */
export type CustomerFormState =
  (ActionResult<never, CustomerField> & { values?: CustomerFormValues }) | null;

const SESSION_EXPIRED_MESSAGE = "Tu sesión ha caducado. Vuelve a iniciar sesión.";
const SESSION_CHECK_FAILED_MESSAGE =
  "No se ha podido comprobar la sesión. Inténtalo de nuevo en unos minutos.";
const INVALID_MESSAGE = "Revisa los campos marcados.";
const SAVE_FAILED_MESSAGE = "No se ha podido guardar el cliente. Inténtalo de nuevo.";

/** Da de alta un cliente y lleva a su ficha. */
export async function createCustomerAction(
  _previous: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  return saveCustomer(formData, (input) => createCustomer(input));
}

/** Guarda los cambios de un cliente y lleva a su ficha. */
export async function updateCustomerAction(
  customerId: string,
  _previous: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const id = customerIdSchema.safeParse(customerId);
  if (!id.success) {
    return { ok: false, error: "No se ha encontrado el cliente." };
  }
  return saveCustomer(formData, (input) => updateCustomer(id.data, input));
}

async function saveCustomer(
  formData: FormData,
  save: (input: CustomerInput) => Promise<SaveCustomerResult>,
): Promise<CustomerFormState> {
  const values = readCustomerFormValues(formData);

  // La sesión se comprueba en el servidor antes de tocar datos: nunca se fía del cliente.
  let user: CurrentUser | null;
  try {
    user = await getSessionUser();
  } catch {
    return { ok: false, error: SESSION_CHECK_FAILED_MESSAGE, values };
  }
  if (!user) {
    return { ok: false, error: SESSION_EXPIRED_MESSAGE, values };
  }

  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: INVALID_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }

  let result: SaveCustomerResult;
  try {
    result = await save(parsed.data);
  } catch (error) {
    // Deja pasar las redirecciones de Next.js (p. ej. a /login si la sesión ya no vale).
    unstable_rethrow(error);
    return { ok: false, error: SAVE_FAILED_MESSAGE, values };
  }

  if (!result.ok) {
    const error =
      result.reason === "not_found"
        ? "No se ha encontrado el cliente."
        : result.reason === "invalid"
          ? "Los datos del cliente no son válidos. Revísalos y vuelve a intentarlo."
          : SAVE_FAILED_MESSAGE;
    return { ok: false, error, values };
  }

  revalidatePath("/customers", "layout");
  redirect(`/customers/${result.id}`);
}
