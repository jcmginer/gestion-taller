import { z } from "zod";
import { readFormText } from "./forms";
import { optionalPriceCentsSchema, PRICE_INPUT_MAX_LENGTH } from "./money";

/** Formulario «Ajustes del taller»: de momento, solo el precio por hora (opcional). */
export const workshopSettingsSchema = z.object({
  hourlyRate: optionalPriceCentsSchema(),
});

export type WorkshopSettingsInput = z.infer<typeof workshopSettingsSchema>;
export type WorkshopSettingsField = keyof WorkshopSettingsInput;
export type WorkshopSettingsFormValues = Record<WorkshopSettingsField, string>;

/** Lee los campos del formulario de ajustes como texto (solo para repintarlo). */
export function readWorkshopSettingsFormValues(formData: FormData): WorkshopSettingsFormValues {
  return { hourlyRate: readFormText(formData, "hourlyRate", PRICE_INPUT_MAX_LENGTH + 1) };
}
