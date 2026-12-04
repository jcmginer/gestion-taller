"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { type SaveWorkshopResult, updateWorkshopHourlyRate } from "@/lib/data/workshops";
import { centsToInput } from "@/lib/money";
import {
  readWorkshopSettingsFormValues,
  type WorkshopSettingsField,
  type WorkshopSettingsFormValues,
  workshopSettingsSchema,
} from "@/lib/workshops";
import { checkActionSession, INVALID_FORM_MESSAGE } from "../action-session";

/** Se devuelven siempre los valores escritos (también al guardar) para repintar el formulario. */
export type WorkshopSettingsFormState =
  | (ActionResult<{ message: string }, WorkshopSettingsField> & {
      values?: WorkshopSettingsFormValues;
    })
  | null;

const SAVE_FAILED_MESSAGE = "No se han podido guardar los ajustes. Inténtalo de nuevo.";

/** Guarda el precio por hora del taller. */
export async function updateWorkshopSettingsAction(
  _previous: WorkshopSettingsFormState,
  formData: FormData,
): Promise<WorkshopSettingsFormState> {
  const values = readWorkshopSettingsFormValues(formData);

  // La sesión se comprueba en el servidor antes de tocar datos: nunca se fía del cliente.
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError, values };
  }

  const parsed = workshopSettingsSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: INVALID_FORM_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }

  let result: SaveWorkshopResult;
  try {
    result = await updateWorkshopHourlyRate(parsed.data.hourlyRate);
  } catch (error) {
    // Deja pasar las redirecciones de Next.js (p. ej. a /login si la sesión ya no vale).
    unstable_rethrow(error);
    return { ok: false, error: SAVE_FAILED_MESSAGE, values };
  }
  if (!result.ok) {
    const error =
      result.reason === "invalid"
        ? "El precio por hora no es válido. Revísalo y vuelve a intentarlo."
        : SAVE_FAILED_MESSAGE;
    return { ok: false, error, values };
  }

  // El panel muestra el precio por hora.
  revalidatePath("/", "layout");
  // Se muestra el precio tal como queda guardado («45» → «45,00»).
  const saved = parsed.data.hourlyRate;
  return {
    ok: true,
    data: { message: "Ajustes guardados." },
    values: { hourlyRate: saved === null ? "" : centsToInput(saved) },
  };
}
