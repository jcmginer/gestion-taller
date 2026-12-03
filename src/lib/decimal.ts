/**
 * Números con hasta 2 decimales escritos por el usuario («12,50», «0.5», «1.234,56»),
 * convertidos a centésimas enteras sin pasar por coma flotante.
 * Se usan para los precios (céntimos de euro) y para las horas y cantidades de las líneas.
 */

/** Máximo de decimales admitidos. */
export const MAX_DECIMALS = 2;

export type HundredthsParseError =
  /** No se ha escrito nada. */
  | "empty"
  /** No es un número (letras, varios separadores, etc.). */
  | "format"
  /** Empieza por un signo menos. */
  | "negative"
  /** Tiene más de 2 decimales. */
  | "too_many_decimals"
  /** Pasa del máximo indicado. */
  | "too_large";

export type HundredthsParseResult =
  { ok: true; value: number } | { ok: false; error: HundredthsParseError };

export type ParseHundredthsOptions = {
  /** Valor máximo admitido, en centésimas. */
  max: number;
  /**
   * Admite separador de miles con punto o espacio («1.234,56», «1 234»). Entonces el punto
   * seguido de grupos de tres cifras se toma como miles, y los decimales van con coma.
   */
  allowThousands?: boolean;
};

/** Dígitos y, opcionalmente, coma o punto decimal: «12», «12,5», «0.25», «1,234» (3 decimales). */
const PLAIN_PATTERN = /^(\d+)(?:[.,](\d+))?$/;
/** Miles con punto o espacio y, opcionalmente, decimales con coma: «1.234», «12 345,6». */
const GROUPED_PATTERN = /^(\d{1,3}(?:([.\s])\d{3})(?:\2\d{3})*)(?:,(\d+))?$/;
/** Más cifras enteras de las que caben con seguridad en un entero de JavaScript. */
const MAX_INTEGER_DIGITS = 12;

/**
 * Convierte un número escrito por el usuario a centésimas enteras: «12,50» → 1250, «0,5» → 50.
 * Admite coma o punto decimal y hasta 2 decimales. Se calcula con enteros a partir del texto,
 * nunca multiplicando un número con decimales, así que no hay errores de redondeo.
 */
export function parseHundredths(
  raw: string,
  { max, allowThousands = false }: ParseHundredthsOptions,
): HundredthsParseResult {
  const text = raw.trim();
  if (text === "") {
    return { ok: false, error: "empty" };
  }
  if (/^[-−]/.test(text)) {
    return { ok: false, error: "negative" };
  }

  let integerDigits: string;
  let decimalDigits: string;
  const grouped = allowThousands ? GROUPED_PATTERN.exec(text) : null;
  const plain = PLAIN_PATTERN.exec(text);
  if (grouped) {
    integerDigits = grouped[1].replace(/[.\s]/g, "");
    decimalDigits = grouped[3] ?? "";
  } else if (plain) {
    integerDigits = plain[1];
    decimalDigits = plain[2] ?? "";
  } else {
    return { ok: false, error: "format" };
  }

  if (decimalDigits.length > MAX_DECIMALS) {
    return { ok: false, error: "too_many_decimals" };
  }
  if (integerDigits.replace(/^0+/, "").length > MAX_INTEGER_DIGITS) {
    return { ok: false, error: "too_large" };
  }
  const value = Number(integerDigits) * 100 + Number(decimalDigits.padEnd(MAX_DECIMALS, "0"));
  if (value > max) {
    return { ok: false, error: "too_large" };
  }
  return { ok: true, value };
}

/**
 * Escribe unas centésimas como texto para rellenar un campo de formulario, con coma decimal
 * y sin separador de miles (lo que `parseHundredths` vuelve a leer igual).
 * Con `fixedDecimals` siempre lleva 2 decimales (precios: «45,00»); si no, solo los necesarios
 * (horas y cantidades: «0,5», «1,25», «4»).
 */
export function hundredthsToInput(value: number, { fixedDecimals = false } = {}): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Se esperaba un entero de centésimas no negativo: ${value}`);
  }
  const integerPart = Math.floor(value / 100);
  const decimals = String(value % 100).padStart(MAX_DECIMALS, "0");
  const shownDecimals = fixedDecimals ? decimals : decimals.replace(/0+$/, "");
  return shownDecimals === "" ? String(integerPart) : `${integerPart},${shownDecimals}`;
}
