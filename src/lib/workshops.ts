import { z } from "zod";
import { EMAIL_MAX_LENGTH, optionalEmailSchema, optionalSpanishPhoneSchema } from "./customers";
import { optionalText, readFormText } from "./forms";
import { optionalPriceCentsSchema, PRICE_INPUT_MAX_LENGTH } from "./money";

/** Longitud máxima de la dirección: la misma que impone el `check` de `workshops`. */
export const WORKSHOP_ADDRESS_MAX_LENGTH = 200;
/** Longitud máxima de lo que se escribe en el teléfono («+34 612 345 678» y margen). */
export const WORKSHOP_PHONE_INPUT_MAX_LENGTH = 30;

/**
 * Formulario «Ajustes del taller»: precio por hora y datos de contacto que salen en los
 * presupuestos y órdenes impresos. Todos opcionales; vacíos se guardan como `null`.
 */
export const workshopSettingsSchema = z.object({
  hourlyRate: optionalPriceCentsSchema(),
  address: optionalText().pipe(
    z
      .string()
      .max(
        WORKSHOP_ADDRESS_MAX_LENGTH,
        `La dirección no puede tener más de ${WORKSHOP_ADDRESS_MAX_LENGTH} caracteres.`,
      )
      .nullable(),
  ),
  phone: optionalSpanishPhoneSchema(),
  email: optionalEmailSchema(),
});

export type WorkshopSettingsInput = z.infer<typeof workshopSettingsSchema>;
export type WorkshopSettingsField = keyof WorkshopSettingsInput;
export type WorkshopSettingsFormValues = Record<WorkshopSettingsField, string>;

/** Lee los campos del formulario de ajustes como texto (solo para repintarlo). */
export function readWorkshopSettingsFormValues(formData: FormData): WorkshopSettingsFormValues {
  return {
    hourlyRate: readFormText(formData, "hourlyRate", PRICE_INPUT_MAX_LENGTH + 1),
    address: readFormText(formData, "address", WORKSHOP_ADDRESS_MAX_LENGTH + 1),
    phone: readFormText(formData, "phone", WORKSHOP_PHONE_INPUT_MAX_LENGTH + 1),
    email: readFormText(formData, "email", EMAIL_MAX_LENGTH + 1),
  };
}
