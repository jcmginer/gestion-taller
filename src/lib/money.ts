import { z } from "zod";
import { hundredthsToInput, type HundredthsParseResult, parseHundredths } from "./decimal";
import { formatEuros } from "./format";

/**
 * Importes en céntimos enteros (decisión 0002). Este es el único punto donde lo que escribe
 * el usuario («12,50») se convierte a céntimos (1250).
 */

/** Precio máximo de una línea o del precio por hora: 999.999,99 €. Igual que en la base de datos. */
export const MAX_PRICE_CENTS = 99_999_999;

/** Longitud máxima de lo que se escribe en un campo de precio («999.999,99 €» y algo de margen). */
export const PRICE_INPUT_MAX_LENGTH = 20;

/**
 * Convierte un precio escrito por el usuario a céntimos: «12,50» → 1250, «12.5» → 1250,
 * «1.234,56» → 123456, «45» → 4500. Admite el símbolo € al final.
 * Como mucho 2 decimales, sin negativos y hasta 999.999,99 €.
 */
export function parseEurosToCents(raw: string): HundredthsParseResult {
  const text = raw.trim().replace(/\s*€$/, "");
  return parseHundredths(text, { max: MAX_PRICE_CENTS, allowThousands: true });
}

/** Céntimos como texto para rellenar un campo de precio: 4500 → «45,00». */
export function centsToInput(cents: number): string {
  return hundredthsToInput(cents, { fixedDecimals: true });
}

const PRICE_ERROR_MESSAGES = {
  empty: "Escribe el precio.",
  format: "Escribe el precio en euros, por ejemplo 12,50.",
  negative: "El precio no puede ser negativo.",
  too_many_decimals: "El precio admite como mucho 2 decimales.",
  too_large: `El precio no puede pasar de ${formatEuros(MAX_PRICE_CENTS)}.`,
} as const;

/** Precio obligatorio de un formulario, en céntimos. */
export function priceCentsSchema() {
  return priceTextSchema().transform(toCents);
}

/** Precio opcional de un formulario, en céntimos: vacío es `null`. */
export function optionalPriceCentsSchema() {
  return priceTextSchema().transform((value, context) =>
    value.trim() === "" ? null : toCents(value, context),
  );
}

function priceTextSchema() {
  return z
    .string({ error: PRICE_ERROR_MESSAGES.format })
    .max(PRICE_INPUT_MAX_LENGTH, PRICE_ERROR_MESSAGES.format);
}

function toCents(value: string, context: z.RefinementCtx): number {
  const parsed = parseEurosToCents(value);
  if (!parsed.ok) {
    context.addIssue({ code: "custom", message: PRICE_ERROR_MESSAGES[parsed.error] });
    return z.NEVER;
  }
  return parsed.value;
}
