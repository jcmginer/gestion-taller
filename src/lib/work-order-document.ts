import type { WorkOrderStatus } from "./work-order-status";

/** Documento imprimible de una orden: presupuesto u orden de reparación. */
export type WorkOrderDocumentKind = "quote" | "repair_order";

/**
 * Qué documento sale al imprimir según el estado: mientras se decide (presupuestada, aceptada
 * o rechazada) es un presupuesto; en cuanto el coche entra en el taller, orden de reparación.
 */
const DOCUMENT_KIND_BY_STATUS: Readonly<Record<WorkOrderStatus, WorkOrderDocumentKind>> = {
  quoted: "quote",
  approved: "quote",
  rejected: "quote",
  in_progress: "repair_order",
  ready: "repair_order",
  delivered: "repair_order",
};

/** Título de cada documento tal como se imprime. */
export const WORK_ORDER_DOCUMENT_TITLES: Readonly<Record<WorkOrderDocumentKind, string>> = {
  quote: "Presupuesto",
  repair_order: "Orden de reparación",
};

/** Validez del presupuesto (fija, no configurable): solo sale en los presupuestos. */
export const QUOTE_VALIDITY_TEXT = "Válido 30 días desde la fecha del presupuesto";

/** Documento que corresponde a una orden en el estado dado. */
export function workOrderDocumentKind(status: WorkOrderStatus): WorkOrderDocumentKind {
  const kind = DOCUMENT_KIND_BY_STATUS[status];
  if (!kind) {
    throw new RangeError(`Estado de orden no válido: ${String(status)}`);
  }
  return kind;
}

/** Título del documento imprimible de una orden en el estado dado. */
export function workOrderDocumentTitle(status: WorkOrderStatus): string {
  return WORK_ORDER_DOCUMENT_TITLES[workOrderDocumentKind(status)];
}

/**
 * Texto de validez que lleva el documento, o `null` si no lleva: solo los presupuestos aún
 * vigentes (presupuestada o aceptada). Ni el rechazado ni la orden de reparación.
 */
export function workOrderDocumentValidity(status: WorkOrderStatus): string | null {
  return workOrderDocumentKind(status) === "quote" && status !== "rejected"
    ? QUOTE_VALIDITY_TEXT
    : null;
}

/** Marca del presupuesto rechazado, que sale también al imprimir. */
export const REJECTED_QUOTE_MARK = "Rechazado";

/** Marca visible que lleva el documento (solo el presupuesto rechazado), o `null`. */
export function workOrderDocumentMark(status: WorkOrderStatus): string | null {
  return workOrderDocumentKind(status) === "quote" && status === "rejected"
    ? REJECTED_QUOTE_MARK
    : null;
}

/**
 * Indica si el documento lleva, además de la fecha del presupuesto, la de entrada en taller:
 * solo la orden de reparación.
 */
export function showsWorkshopEntryDate(status: WorkOrderStatus): boolean {
  return workOrderDocumentKind(status) === "repair_order";
}
