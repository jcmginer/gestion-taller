import { z } from "zod";
import { hundredthsToInput, parseHundredths } from "./decimal";
import { formatHundredths } from "./format";
import { optionalText, readFormText } from "./forms";
import { priceCentsSchema, PRICE_INPUT_MAX_LENGTH } from "./money";
import type { Database } from "./supabase/types";
import { parseMileage } from "./vehicles";
import type { WorkOrderStatus } from "./work-order-status";

export type { WorkOrderStatus };
export type WorkOrderLineKind = Database["public"]["Enums"]["work_order_line_kind"];

/** Límites: los mismos que imponen los `check` de `work_orders` y `work_order_lines`. */
export const WORK_ORDER_DESCRIPTION_MAX_LENGTH = 2000;
export const LINE_DESCRIPTION_MAX_LENGTH = 200;
export const LINE_REFERENCE_MAX_LENGTH = 60;
/** Horas o cantidad máximas de una línea, en centésimas (9.999,99). */
export const MAX_QUANTITY_HUNDREDTHS = 999_999;
/** Longitud máxima de lo que se escribe en el campo de horas o cantidad. */
export const QUANTITY_INPUT_MAX_LENGTH = 10;
/** Longitud máxima de lo que se escribe en el campo de kilómetros («9.999.999» y margen). */
export const MILEAGE_INPUT_MAX_LENGTH = 20;

/** IVA general en España, en porcentaje. */
export const VAT_RATE_PERCENT = 21;

/** Nombre de cada estado en la interfaz. */
export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  quoted: "Presupuestada",
  approved: "Aceptada",
  rejected: "Rechazada",
  in_progress: "En taller",
  ready: "Lista",
  delivered: "Entregada",
};

/** Nombre de cada tipo de línea en la interfaz. */
export const LINE_KIND_LABELS: Record<WorkOrderLineKind, string> = {
  labour: "Mano de obra",
  part: "Recambio",
};

/**
 * Horas o cantidad de una línea (en centésimas) tal como se muestran: con «h» en la mano de
 * obra («1,25 h») y sin unidad en los recambios («4,5»).
 */
export function formatLineQuantity(kind: WorkOrderLineKind, quantityHundredths: number): string {
  const quantity = formatHundredths(quantityHundredths);
  return kind === "labour" ? `${quantity} h` : quantity;
}

/** Número de orden tal como se muestra: año y número correlativo con 4 cifras («OR-2026-0001»). */
export function formatWorkOrderNumber(year: number, number: number): string {
  if (!Number.isInteger(year) || !Number.isInteger(number) || number < 1) {
    throw new RangeError(`Número de orden no válido: ${year}/${number}`);
  }
  return `OR-${year}-${String(number).padStart(4, "0")}`;
}

/** Número de órdenes con su sustantivo: «0 órdenes», «1 orden», «12 órdenes». */
export function formatWorkOrderCount(count: number): string {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`Se esperaba un número de órdenes entero no negativo: ${count}`);
  }
  return count === 1 ? "1 orden" : `${count} órdenes`;
}

/**
 * División entera redondeando al entero más cercano y, en el empate exacto (medio céntimo),
 * hacia arriba («half-up»): 12,345 € → 12,35 €; 12,344 € → 12,34 €.
 * Solo para enteros no negativos (los importes de las órdenes nunca son negativos).
 * Se calcula con enteros: el cociente y el resto son exactos, sin coma flotante.
 */
export function divideRoundingHalfUp(numerator: number, divisor: number): number {
  if (!Number.isSafeInteger(numerator) || numerator < 0) {
    throw new RangeError(`Se esperaba un entero no negativo: ${numerator}`);
  }
  if (!Number.isSafeInteger(divisor) || divisor <= 0) {
    throw new RangeError(`Se esperaba un divisor entero positivo: ${divisor}`);
  }
  const remainder = numerator % divisor;
  const quotient = (numerator - remainder) / divisor;
  return remainder * 2 >= divisor ? quotient + 1 : quotient;
}

/** Lo que hace falta de una línea para calcular su importe. */
export type LineAmountInput = {
  /** Horas o cantidad en centésimas (1,25 = 125). */
  quantityHundredths: number;
  /** Precio por hora o por unidad, en céntimos y sin IVA. */
  unitPriceCents: number;
};

/**
 * Importe de una línea en céntimos, sin IVA: horas (o cantidad) × precio, calculado con el
 * valor exacto y redondeado una sola vez al céntimo (half-up).
 * Ejemplo: 1,25 h × 45,00 € = 56,25 €; 0,33 × 0,05 € = 0,0165 € → 0,02 €.
 */
export function lineAmountCents({ quantityHundredths, unitPriceCents }: LineAmountInput): number {
  const exact = quantityHundredths * unitPriceCents;
  if (
    !Number.isSafeInteger(quantityHundredths) ||
    !Number.isSafeInteger(unitPriceCents) ||
    !Number.isSafeInteger(exact)
  ) {
    throw new RangeError(
      `Importe de línea fuera de rango: ${quantityHundredths} × ${unitPriceCents}`,
    );
  }
  return divideRoundingHalfUp(exact, 100);
}

export type WorkOrderTotals = {
  /** Base imponible: suma de los importes (ya redondeados) de las líneas. */
  baseCents: number;
  /** IVA (21 %) sobre la base, redondeado una vez al céntimo (half-up). */
  vatCents: number;
  /** Total: base + IVA. */
  totalCents: number;
};

/**
 * Totales de una orden (D-27): cada línea se redondea al céntimo; la base es la suma de las
 * líneas; el IVA se calcula una vez sobre la base y se redondea al céntimo; total = base + IVA.
 */
export function calculateTotals(lines: readonly LineAmountInput[]): WorkOrderTotals {
  const baseCents = lines.reduce((sum, line) => sum + lineAmountCents(line), 0);
  const vatCents = divideRoundingHalfUp(baseCents * VAT_RATE_PERCENT, 100);
  return { baseCents, vatCents, totalCents: baseCents + vatCents };
}

/** Identificador de una orden (llega en la URL o en una acción). */
export const workOrderIdSchema = z.uuid("La orden no es válida.");
/** Identificador de una línea (llega en la URL o en una acción). */
export const workOrderLineIdSchema = z.uuid("La línea no es válida.");
/** Tipo de línea (llega en la URL al añadir una línea). */
export const lineKindSchema = z.enum(["labour", "part"]);

// --- Alta de la orden ---------------------------------------------------------------------

export const workOrderSchema = z.object({
  description: z
    .string({ error: "Describe la avería o el trabajo a realizar." })
    .trim()
    .min(1, "Describe la avería o el trabajo a realizar.")
    .max(
      WORK_ORDER_DESCRIPTION_MAX_LENGTH,
      `La descripción no puede tener más de ${WORK_ORDER_DESCRIPTION_MAX_LENGTH} caracteres.`,
    ),
  mileage: z
    .string({ error: "Escribe los kilómetros del vehículo." })
    .trim()
    .min(1, "Escribe los kilómetros del vehículo.")
    .max(MILEAGE_INPUT_MAX_LENGTH, "Escribe los kilómetros como un número entero, sin decimales.")
    .transform((value, context) => {
      const mileage = parseMileage(value);
      if (mileage === null) {
        context.addIssue({
          code: "custom",
          message: "Escribe los kilómetros como un número entero, sin decimales.",
        });
        return z.NEVER;
      }
      return mileage;
    }),
  // Casilla «Confirmo que los kilómetros son correctos»: marcada llega como "on".
  confirmLowerMileage: z.string().transform((value) => value === "on"),
});

export type WorkOrderInput = z.infer<typeof workOrderSchema>;
export type WorkOrderField = keyof WorkOrderInput;
export type WorkOrderFormValues = Record<WorkOrderField, string>;

export const EMPTY_WORK_ORDER_FORM_VALUES: WorkOrderFormValues = {
  description: "",
  mileage: "",
  confirmLowerMileage: "",
};

/** Lee los campos del formulario de alta de orden como texto (solo para repintarlo). */
export function readWorkOrderFormValues(formData: FormData): WorkOrderFormValues {
  return {
    description: readFormText(formData, "description", WORK_ORDER_DESCRIPTION_MAX_LENGTH + 1),
    mileage: readFormText(formData, "mileage", MILEAGE_INPUT_MAX_LENGTH + 1),
    confirmLowerMileage: readFormText(formData, "confirmLowerMileage", 2),
  };
}

// --- Líneas ---------------------------------------------------------------------------------

/** Textos que cambian según el tipo de línea: «horas» o «cantidad». */
const QUANTITY_TEXTS: Record<
  WorkOrderLineKind,
  { empty: string; format: string; notPositive: string; decimals: string; tooLarge: string }
> = {
  labour: {
    empty: "Escribe las horas.",
    format: "Escribe las horas como un número, por ejemplo 1,5.",
    notPositive: "Las horas tienen que ser más que cero.",
    decimals: "Las horas admiten como mucho 2 decimales (por ejemplo 1,25).",
    tooLarge: `Las horas no pueden pasar de ${hundredthsToInput(MAX_QUANTITY_HUNDREDTHS)}.`,
  },
  part: {
    empty: "Escribe la cantidad.",
    format: "Escribe la cantidad como un número, por ejemplo 4,5.",
    notPositive: "La cantidad tiene que ser más que cero.",
    decimals: "La cantidad admite como mucho 2 decimales (por ejemplo 4,25).",
    tooLarge: `La cantidad no puede pasar de ${hundredthsToInput(MAX_QUANTITY_HUNDREDTHS)}.`,
  },
};

/**
 * Convierte las horas o la cantidad escritas por el usuario a centésimas enteras:
 * «0,5» → 50, «4.5» → 450, «1,25» → 125. Coma o punto decimal, hasta 2 decimales,
 * mayor que cero y como mucho 9.999,99. Si no es válida, devuelve el mensaje de error.
 */
export function parseQuantity(
  raw: string,
  kind: WorkOrderLineKind,
): { ok: true; value: number } | { ok: false; message: string } {
  const texts = QUANTITY_TEXTS[kind];
  const parsed = parseHundredths(raw, { max: MAX_QUANTITY_HUNDREDTHS });
  if (!parsed.ok) {
    const message = {
      empty: texts.empty,
      format: texts.format,
      negative: texts.notPositive,
      too_many_decimals: texts.decimals,
      too_large: texts.tooLarge,
    }[parsed.error];
    return { ok: false, message };
  }
  if (parsed.value === 0) {
    return { ok: false, message: texts.notPositive };
  }
  return parsed;
}

/** Esquema del formulario de una línea; los mensajes dependen del tipo (horas o cantidad). */
export function workOrderLineSchema(kind: WorkOrderLineKind) {
  return z.object({
    description: z
      .string({ error: "Escribe la descripción." })
      .trim()
      .min(1, "Escribe la descripción.")
      .max(
        LINE_DESCRIPTION_MAX_LENGTH,
        `La descripción no puede tener más de ${LINE_DESCRIPTION_MAX_LENGTH} caracteres.`,
      ),
    // Solo los recambios llevan referencia; en mano de obra se ignora.
    reference: optionalText()
      .refine((value) => value === null || value.length <= LINE_REFERENCE_MAX_LENGTH, {
        message: `La referencia no puede tener más de ${LINE_REFERENCE_MAX_LENGTH} caracteres.`,
      })
      .transform((value) => (kind === "part" ? value : null)),
    quantity: z
      .string({ error: QUANTITY_TEXTS[kind].format })
      .max(QUANTITY_INPUT_MAX_LENGTH, QUANTITY_TEXTS[kind].format)
      .transform((value, context) => {
        const parsed = parseQuantity(value, kind);
        if (!parsed.ok) {
          context.addIssue({ code: "custom", message: parsed.message });
          return z.NEVER;
        }
        return parsed.value;
      }),
    unitPrice: priceCentsSchema(),
  });
}

export type WorkOrderLineInput = z.infer<ReturnType<typeof workOrderLineSchema>>;
export type WorkOrderLineField = keyof WorkOrderLineInput;
export type WorkOrderLineFormValues = Record<WorkOrderLineField, string>;

/** Lee los campos del formulario de una línea como texto (solo para repintarlo). */
export function readWorkOrderLineFormValues(formData: FormData): WorkOrderLineFormValues {
  return {
    description: readFormText(formData, "description", LINE_DESCRIPTION_MAX_LENGTH + 1),
    reference: readFormText(formData, "reference", LINE_REFERENCE_MAX_LENGTH + 1),
    quantity: readFormText(formData, "quantity", QUANTITY_INPUT_MAX_LENGTH + 1),
    unitPrice: readFormText(formData, "unitPrice", PRICE_INPUT_MAX_LENGTH + 1),
  };
}
