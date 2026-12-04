import { z } from "zod";
import { Constants, type Database } from "./supabase/types";

export type WorkOrderStatus = Database["public"]["Enums"]["work_order_status"];

/** Todos los estados, en el orden del ciclo de la orden (vienen del tipo de la base de datos). */
export const WORK_ORDER_STATUSES: readonly WorkOrderStatus[] =
  Constants.public.Enums.work_order_status;

/** Estado de una orden (llega en una acción). */
export const workOrderStatusSchema = z.enum(Constants.public.Enums.work_order_status, {
  error: "El estado no es válido.",
});

/**
 * Transiciones válidas desde cada estado (D-28): presupuestada → aceptada o rechazada;
 * aceptada → en taller; en taller → lista; lista → entregada. Sin saltos ni vuelta atrás.
 * La base de datos impone la misma tabla (`work_order_status_transition_allowed`); la prueba
 * e2e/work-order-status.db.spec.ts comprueba que las dos coinciden en todos los pares.
 */
export const WORK_ORDER_TRANSITIONS: Readonly<Record<WorkOrderStatus, readonly WorkOrderStatus[]>> =
  {
    quoted: ["approved", "rejected"],
    approved: ["in_progress"],
    rejected: [],
    in_progress: ["ready"],
    ready: ["delivered"],
    delivered: [],
  };

/** Estados en los que la orden y sus líneas ya no se pueden modificar (D-29). */
const LOCKED_STATUSES: readonly WorkOrderStatus[] = ["rejected", "delivered"];

/** Mensaje cuando se intenta modificar una orden bloqueada (D-29). */
export const LOCKED_WORK_ORDER_MESSAGE =
  "Esta orden está entregada o rechazada y ya no se puede modificar.";

/** Indica si el valor es uno de los estados conocidos. */
export function isWorkOrderStatus(value: unknown): value is WorkOrderStatus {
  return typeof value === "string" && (WORK_ORDER_STATUSES as readonly string[]).includes(value);
}

/**
 * Indica si una orden puede pasar de `from` a `to` (D-28). Quedarse en el mismo estado no es
 * una transición, y con un estado desconocido la respuesta es siempre `false`.
 */
export function canTransition(from: string, to: string): boolean {
  if (!isWorkOrderStatus(from) || !isWorkOrderStatus(to)) {
    return false;
  }
  return WORK_ORDER_TRANSITIONS[from].includes(to);
}

/** Estados a los que puede pasar una orden desde `status`; ninguno si es desconocido. */
export function nextStatuses(status: string): readonly WorkOrderStatus[] {
  return isWorkOrderStatus(status) ? WORK_ORDER_TRANSITIONS[status] : [];
}

/**
 * Indica si una orden en este estado está bloqueada: entregada o rechazada (D-29).
 * Un estado desconocido se trata como bloqueado, para no permitir cambios por error.
 */
export function isWorkOrderLocked(status: string): boolean {
  return !isWorkOrderStatus(status) || LOCKED_STATUSES.includes(status);
}

/** Cómo se presenta en la ficha la acción de pasar a cada estado. */
export type StatusAction = {
  to: WorkOrderStatus;
  /** Texto del botón. */
  label: string;
  /**
   * Si bloquea la orden, se pide confirmación antes de aplicarla: texto de la pregunta
   * y del botón que la confirma. Si no, `null`.
   */
  confirmation: { question: string; confirmLabel: string } | null;
};

const STATUS_ACTIONS: Partial<Record<WorkOrderStatus, Omit<StatusAction, "to">>> = {
  approved: { label: "Aceptar presupuesto", confirmation: null },
  rejected: {
    label: "Rechazar presupuesto",
    confirmation: {
      question:
        "¿Rechazar el presupuesto? La orden quedará rechazada y ya no se podrán cambiar ni ella ni sus líneas.",
      confirmLabel: "Sí, rechazar presupuesto",
    },
  },
  in_progress: { label: "Pasar a taller", confirmation: null },
  ready: { label: "Marcar como lista", confirmation: null },
  delivered: {
    label: "Entregar",
    confirmation: {
      question:
        "¿Entregar el vehículo? La orden quedará entregada y ya no se podrán cambiar ni ella ni sus líneas.",
      confirmLabel: "Sí, entregar",
    },
  },
};

/** Acciones que la ficha ofrece desde el estado actual, en el orden de la tabla de transiciones. */
export function statusActions(status: string): StatusAction[] {
  return nextStatuses(status).flatMap((to) => {
    const action = STATUS_ACTIONS[to];
    return action ? [{ to, ...action }] : [];
  });
}
