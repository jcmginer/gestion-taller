import { z } from "zod";
import { optionalText, readFormText, stripSeparators } from "./forms";
import { SEARCH_QUERY_MAX_LENGTH } from "./search";

/** Longitudes máximas: las mismas que imponen los `check` de la tabla `customers`. */
export const CUSTOMER_NAME_MAX_LENGTH = 120;
/** Longitud máxima de un email (clientes y taller): la imponen los `check` de la base de datos. */
export const EMAIL_MAX_LENGTH = 254;
export const CUSTOMER_NOTES_MAX_LENGTH = 2000;

/**
 * Normaliza un teléfono español: quita espacios, guiones y puntos y el prefijo +34.
 * Devuelve los 9 dígitos (empezando por 6, 7, 8 o 9) o `null` si no es válido.
 */
export function normalizeSpanishPhone(raw: string): string | null {
  const compact = stripSeparators(raw);
  const match = /^(?:\+34)?([6-9]\d{8})$/.exec(compact);
  return match ? match[1] : null;
}

export const SPANISH_PHONE_MESSAGE =
  "Escribe un teléfono español de 9 dígitos que empiece por 6, 7, 8 o 9.";

/** Normaliza un teléfono escrito (no vacío) o añade el error de formato al esquema. */
function toSpanishPhone(value: string, context: z.RefinementCtx): string {
  const phone = normalizeSpanishPhone(value);
  if (!phone) {
    context.addIssue({ code: "custom", message: SPANISH_PHONE_MESSAGE });
    return z.NEVER;
  }
  return phone;
}

/** Teléfono español opcional: vacío → `null`; si no, normalizado (9 dígitos) o error. */
export function optionalSpanishPhoneSchema() {
  return optionalText().transform((value, context) =>
    value === null ? null : toSpanishPhone(value, context),
  );
}

/** Email opcional: vacío → `null`; si no, con formato válido y como mucho 254 caracteres. */
export function optionalEmailSchema() {
  return optionalText().pipe(
    z
      .email("Escribe un email válido.")
      .max(EMAIL_MAX_LENGTH, "El email es demasiado largo.")
      .nullable(),
  );
}

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const CIF_CONTROL_LETTERS = "JABCDEFGHI";

/** Pone un NIF/NIE/CIF en mayúsculas y sin espacios, guiones ni puntos. */
export function normalizeTaxId(raw: string): string {
  return stripSeparators(raw).toUpperCase();
}

/**
 * Indica si un NIF, NIE o CIF español (ya normalizado) tiene formato válido
 * y su letra o dígito de control es correcto.
 * La base de datos aplica la misma regla (`public.is_valid_spanish_tax_id`).
 */
export function isValidSpanishTaxId(value: string): boolean {
  if (/^\d{8}[A-Z]$/.test(value)) {
    return dniLetter(Number(value.slice(0, 8))) === value[8];
  }
  if (/^[XYZ]\d{7}[A-Z]$/.test(value)) {
    const digits = `${"XYZ".indexOf(value[0])}${value.slice(1, 8)}`;
    return dniLetter(Number(digits)) === value[8];
  }
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(value)) {
    return isValidCifControl(value);
  }
  return false;
}

function dniLetter(number: number): string {
  return DNI_LETTERS[number % 23];
}

function isValidCifControl(value: string): boolean {
  const digits = value.slice(1, 8);
  let total = 0;
  for (let index = 0; index < digits.length; index++) {
    const digit = Number(digits[index]);
    if (index % 2 === 1) {
      total += digit;
    } else {
      const doubled = digit * 2;
      total += Math.floor(doubled / 10) + (doubled % 10);
    }
  }
  const controlDigit = (10 - (total % 10)) % 10;
  const controlLetter = CIF_CONTROL_LETTERS[controlDigit];
  const control = value[8];
  const entity = value[0];

  // Entidades que siempre llevan letra de control y las que siempre llevan dígito.
  if ("NPQRSW".includes(entity)) {
    return control === controlLetter;
  }
  if ("ABEH".includes(entity)) {
    return control === String(controlDigit);
  }
  return control === String(controlDigit) || control === controlLetter;
}

/**
 * NIF, NIE o CIF opcional (clientes y taller): vacío → `null`; si no, normalizado (mayúsculas,
 * sin separadores) y con su letra o dígito de control correctos.
 */
export function optionalTaxIdSchema() {
  return optionalText()
    .transform((value) => (value === null ? null : normalizeTaxId(value)))
    .refine((value) => value === null || isValidSpanishTaxId(value), {
      message: "Escribe un NIF, NIE o CIF válido (revisa la letra o el dígito final).",
    });
}

/** Identificador de un cliente (llega en la URL o en la acción de edición). */
export const customerIdSchema = z.uuid("El cliente no es válido.");

export const customerSchema = z.object({
  name: z
    .string({ error: "Escribe el nombre del cliente." })
    .trim()
    .min(1, "Escribe el nombre del cliente.")
    .max(
      CUSTOMER_NAME_MAX_LENGTH,
      `El nombre no puede tener más de ${CUSTOMER_NAME_MAX_LENGTH} caracteres.`,
    ),
  phone: z
    .string({ error: "Escribe el teléfono del cliente." })
    .trim()
    .min(1, "Escribe el teléfono del cliente.")
    .transform(toSpanishPhone),
  email: optionalEmailSchema(),
  taxId: optionalTaxIdSchema(),
  notes: optionalText().pipe(
    z
      .string()
      .max(
        CUSTOMER_NOTES_MAX_LENGTH,
        `Las notas no pueden tener más de ${CUSTOMER_NOTES_MAX_LENGTH} caracteres.`,
      )
      .nullable(),
  ),
});

export type CustomerInput = z.infer<typeof customerSchema>;
export type CustomerField = keyof CustomerInput;

/** Valores tal como los escribió el usuario, para volver a mostrarlos si hay errores. */
export type CustomerFormValues = Record<CustomerField, string>;

/**
 * Lee los campos del formulario de cliente como texto.
 * Lo que no es texto (o no viene) se toma como vacío, y se recorta a una longitud
 * razonable: solo sirve para repintar el formulario, nunca se guarda sin validar.
 */
export function readCustomerFormValues(formData: FormData): CustomerFormValues {
  const read = (field: CustomerField): string =>
    readFormText(formData, field, CUSTOMER_NOTES_MAX_LENGTH + 1);
  // Objeto literal con el tipo `CustomerFormValues`: si se añade un campo al esquema
  // y no se lee aquí, TypeScript da error.
  return {
    name: read("name"),
    phone: read("phone"),
    email: read("email"),
    taxId: read("taxId"),
    notes: read("notes"),
  };
}

export type CustomerSearch = {
  /** Texto para buscar por nombre (parcial, sin distinguir mayúsculas, tildes ni diéresis). */
  nameTerm: string;
  /** Dígitos para buscar por teléfono, o `null` si lo escrito no parece un teléfono. */
  phoneDigits: string | null;
};

/**
 * Prepara la búsqueda de clientes a partir de lo que escribe el usuario.
 * Para el teléfono se ignoran espacios, guiones y puntos y el prefijo +34.
 * Devuelve `null` si no hay nada que buscar (se listan todos).
 */
export function parseCustomerSearch(query: string): CustomerSearch | null {
  const nameTerm = query.trim().slice(0, SEARCH_QUERY_MAX_LENGTH);
  if (nameTerm === "") {
    return null;
  }
  const compact = stripSeparators(nameTerm);
  const phoneMatch = /^(?:\+34)?(\d+)$/.exec(compact);
  return { nameTerm, phoneDigits: phoneMatch ? phoneMatch[1] : null };
}
