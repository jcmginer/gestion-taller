import { z } from "zod";
import {
  EMAIL_MAX_LENGTH,
  optionalEmailSchema,
  optionalSpanishPhoneSchema,
  optionalTaxIdSchema,
} from "./customers";
import { optionalText, readFormText } from "./forms";
import { optionalPriceCentsSchema, PRICE_INPUT_MAX_LENGTH } from "./money";

/** Longitud máxima del nombre: la misma que impone `workshops_name_length`. */
export const WORKSHOP_NAME_MAX_LENGTH = 120;
/** Longitud máxima de lo que se escribe en el CIF/NIF («B-12.345.674» y margen). */
export const WORKSHOP_TAX_ID_INPUT_MAX_LENGTH = 30;
/** Longitud máxima de la dirección: la misma que impone el `check` de `workshops`. */
export const WORKSHOP_ADDRESS_MAX_LENGTH = 200;
/** Longitud máxima de lo que se escribe en el teléfono («+34 612 345 678» y margen). */
export const WORKSHOP_PHONE_INPUT_MAX_LENGTH = 30;

/**
 * Formulario «Ajustes del taller»: nombre (obligatorio), CIF/NIF, precio por hora y datos de
 * contacto, que salen en los presupuestos y órdenes impresos. Los opcionales vacíos se guardan
 * como `null`.
 */
export const workshopSettingsSchema = z.object({
  name: z
    .string({ error: "Escribe el nombre del taller." })
    .trim()
    .min(1, "Escribe el nombre del taller.")
    .max(
      WORKSHOP_NAME_MAX_LENGTH,
      `El nombre no puede tener más de ${WORKSHOP_NAME_MAX_LENGTH} caracteres.`,
    ),
  // Normalizado (mayúsculas, sin separadores) cumple también `workshops_tax_id_format`.
  taxId: optionalTaxIdSchema(),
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
    name: readFormText(formData, "name", WORKSHOP_NAME_MAX_LENGTH + 1),
    taxId: readFormText(formData, "taxId", WORKSHOP_TAX_ID_INPUT_MAX_LENGTH + 1),
    hourlyRate: readFormText(formData, "hourlyRate", PRICE_INPUT_MAX_LENGTH + 1),
    address: readFormText(formData, "address", WORKSHOP_ADDRESS_MAX_LENGTH + 1),
    phone: readFormText(formData, "phone", WORKSHOP_PHONE_INPUT_MAX_LENGTH + 1),
    email: readFormText(formData, "email", EMAIL_MAX_LENGTH + 1),
  };
}
