"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import {
  type ChangeWorkOrderStatusResult,
  changeWorkOrderStatus,
  type CreateWorkOrderResult,
  createWorkOrder,
  createWorkOrderLine,
  deleteWorkOrderLine,
  getWorkOrderLine,
  type SaveWorkOrderLineResult,
  updateWorkOrderLine,
} from "@/lib/data/work-orders";
import { formatKilometres } from "@/lib/format";
import { vehicleIdSchema } from "@/lib/vehicles";
import {
  canTransition,
  LOCKED_WORK_ORDER_MESSAGE,
  workOrderStatusSchema,
} from "@/lib/work-order-status";
import {
  lineKindSchema,
  readWorkOrderFormValues,
  readWorkOrderLineFormValues,
  type WorkOrderField,
  type WorkOrderFormValues,
  type WorkOrderLineField,
  type WorkOrderLineFormValues,
  type WorkOrderLineInput,
  type WorkOrderLineKind,
  workOrderIdSchema,
  workOrderLineIdSchema,
  workOrderLineSchema,
  workOrderSchema,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";
import { checkActionSession, INVALID_FORM_MESSAGE } from "../action-session";

/**
 * Estado del formulario de alta de orden. Si falla, se devuelven los valores escritos.
 * `mileageConfirmationRequired` pide mostrar la casilla de confirmación de kilómetros (D-30).
 */
export type WorkOrderFormState =
  | (ActionResult<never, WorkOrderField> & {
      values?: WorkOrderFormValues;
      mileageConfirmationRequired?: boolean;
    })
  | null;

/** Estado del formulario de una línea. Si falla, se devuelven los valores escritos. */
export type WorkOrderLineFormState =
  (ActionResult<never, WorkOrderLineField> & { values?: WorkOrderLineFormValues }) | null;

/** Estado del botón de borrar una línea. */
export type DeleteWorkOrderLineState = ActionResult<never> | null;

/** Estado de los botones de cambio de estado de la orden. */
export type ChangeWorkOrderStatusState = ActionResult<null> | null;

const VEHICLE_NOT_FOUND_MESSAGE = "No se ha encontrado el vehículo.";
const ORDER_NOT_FOUND_MESSAGE = "No se ha encontrado la orden.";
const LINE_NOT_FOUND_MESSAGE = "No se ha encontrado la línea.";
const SAVE_ORDER_FAILED_MESSAGE = "No se ha podido crear la orden. Inténtalo de nuevo.";
const SAVE_LINE_FAILED_MESSAGE = "No se ha podido guardar la línea. Inténtalo de nuevo.";
const DELETE_LINE_FAILED_MESSAGE = "No se ha podido borrar la línea. Inténtalo de nuevo.";
const CHANGE_STATUS_FAILED_MESSAGE =
  "No se ha podido cambiar el estado de la orden. Inténtalo de nuevo.";
const INVALID_TRANSITION_MESSAGE = "La orden no puede pasar a ese estado desde el actual.";

const statusChangeSchema = z.object({
  from: workOrderStatusSchema,
  to: workOrderStatusSchema,
});

/** Abre una orden presupuestada para el vehículo y lleva a su ficha. */
export async function createWorkOrderAction(
  vehicleId: string,
  _previous: WorkOrderFormState,
  formData: FormData,
): Promise<WorkOrderFormState> {
  const values = readWorkOrderFormValues(formData);

  // La sesión se comprueba en el servidor antes de tocar datos: nunca se fía del cliente.
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError, values };
  }

  const id = vehicleIdSchema.safeParse(vehicleId);
  if (!id.success) {
    return { ok: false, error: VEHICLE_NOT_FOUND_MESSAGE, values };
  }

  const parsed = workOrderSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: INVALID_FORM_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }

  let result: CreateWorkOrderResult;
  try {
    result = await createWorkOrder(id.data, parsed.data);
  } catch (error) {
    // Deja pasar las redirecciones de Next.js (p. ej. a /login si la sesión ya no vale).
    unstable_rethrow(error);
    return { ok: false, error: SAVE_ORDER_FAILED_MESSAGE, values };
  }

  if (!result.ok) {
    if (result.reason === "mileage_below_previous") {
      const previous =
        result.lastMileageKm === null
          ? "el último kilometraje registrado"
          : `el último kilometraje registrado (${formatKilometres(result.lastMileageKm)})`;
      return {
        ok: false,
        error: "Los kilómetros son menos que los últimos registrados. Revísalos o confírmalos.",
        fieldErrors: {
          mileage: [
            `Son menos que ${previous}. Si es correcto (cambio de cuadro, error de lectura), marca la casilla para confirmarlo.`,
          ],
        },
        mileageConfirmationRequired: true,
        values,
      };
    }
    const error =
      result.reason === "vehicle_not_found"
        ? VEHICLE_NOT_FOUND_MESSAGE
        : result.reason === "invalid"
          ? "Los datos de la orden no son válidos. Revísalos y vuelve a intentarlo."
          : SAVE_ORDER_FAILED_MESSAGE;
    return { ok: false, error, values };
  }

  // Cambian la lista de órdenes y la ficha del vehículo (historial y último kilometraje).
  revalidatePath("/work-orders", "layout");
  revalidatePath("/vehicles", "layout");
  redirect(`/work-orders/${result.id}`);
}

/** Añade una línea de mano de obra o de recambio a la orden y vuelve a su ficha. */
export async function createWorkOrderLineAction(
  workOrderId: string,
  kind: WorkOrderLineKind,
  _previous: WorkOrderLineFormState,
  formData: FormData,
): Promise<WorkOrderLineFormState> {
  const values = readWorkOrderLineFormValues(formData);
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError, values };
  }
  const orderId = workOrderIdSchema.safeParse(workOrderId);
  const lineKind = lineKindSchema.safeParse(kind);
  if (!orderId.success || !lineKind.success) {
    return { ok: false, error: ORDER_NOT_FOUND_MESSAGE, values };
  }
  return saveLine(orderId.data, lineKind.data, values, ORDER_NOT_FOUND_MESSAGE, (input) =>
    createWorkOrderLine(orderId.data, lineKind.data, input),
  );
}

/** Guarda los cambios de una línea y vuelve a la ficha de la orden. */
export async function updateWorkOrderLineAction(
  workOrderId: string,
  lineId: string,
  _previous: WorkOrderLineFormState,
  formData: FormData,
): Promise<WorkOrderLineFormState> {
  const values = readWorkOrderLineFormValues(formData);
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError, values };
  }
  const orderId = workOrderIdSchema.safeParse(workOrderId);
  const id = workOrderLineIdSchema.safeParse(lineId);
  if (!orderId.success || !id.success) {
    return { ok: false, error: LINE_NOT_FOUND_MESSAGE, values };
  }

  // El tipo de la línea se lee de la base de datos: no se fía de lo que mande el navegador.
  let kind: WorkOrderLineKind;
  try {
    const line = await getWorkOrderLine(orderId.data, id.data);
    if (!line) {
      return { ok: false, error: LINE_NOT_FOUND_MESSAGE, values };
    }
    kind = line.kind;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: SAVE_LINE_FAILED_MESSAGE, values };
  }

  return saveLine(orderId.data, kind, values, LINE_NOT_FOUND_MESSAGE, (input) =>
    updateWorkOrderLine(orderId.data, id.data, input),
  );
}

/** Borra una línea de la orden y vuelve a su ficha. */
export async function deleteWorkOrderLineAction(
  workOrderId: string,
  lineId: string,
): Promise<DeleteWorkOrderLineState> {
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError };
  }
  const orderId = workOrderIdSchema.safeParse(workOrderId);
  const id = workOrderLineIdSchema.safeParse(lineId);
  if (!orderId.success || !id.success) {
    return { ok: false, error: LINE_NOT_FOUND_MESSAGE };
  }

  let result: SaveWorkOrderLineResult;
  try {
    result = await deleteWorkOrderLine(orderId.data, id.data);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: DELETE_LINE_FAILED_MESSAGE };
  }
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.reason === "not_found"
          ? LINE_NOT_FOUND_MESSAGE
          : result.reason === "locked"
            ? LOCKED_WORK_ORDER_MESSAGE
            : DELETE_LINE_FAILED_MESSAGE,
    };
  }

  revalidateOrderPaths();
  redirect(`/work-orders/${orderId.data}`);
}

/**
 * Cambia el estado de la orden (D-28). El formulario manda el estado que veía el usuario
 * (`from`) y al que quiere pasar (`to`). Si otra pestaña ya lo cambió, avisa y la ficha
 * se refresca con el estado actual.
 */
export async function changeWorkOrderStatusAction(
  workOrderId: string,
  _previous: ChangeWorkOrderStatusState,
  formData: FormData,
): Promise<ChangeWorkOrderStatusState> {
  const sessionError = await checkActionSession();
  if (sessionError) {
    return { ok: false, error: sessionError };
  }
  const orderId = workOrderIdSchema.safeParse(workOrderId);
  if (!orderId.success) {
    return { ok: false, error: ORDER_NOT_FOUND_MESSAGE };
  }
  const parsed = statusChangeSchema.safeParse({
    from: formData.get("from"),
    to: formData.get("to"),
  });
  if (!parsed.success || !canTransition(parsed.data.from, parsed.data.to)) {
    return { ok: false, error: INVALID_TRANSITION_MESSAGE };
  }

  let result: ChangeWorkOrderStatusResult;
  try {
    result = await changeWorkOrderStatus(orderId.data, parsed.data.from, parsed.data.to);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: CHANGE_STATUS_FAILED_MESSAGE };
  }

  if (!result.ok) {
    if (result.reason === "status_changed") {
      // La ficha se vuelve a pintar con el estado actual y sus acciones.
      revalidateOrderPaths();
      const now = result.currentStatus
        ? ` Ahora está «${WORK_ORDER_STATUS_LABELS[result.currentStatus]}».`
        : "";
      return {
        ok: false,
        error: `El estado de la orden ha cambiado mientras tanto (quizá en otra pestaña).${now} Revisa la ficha actualizada.`,
      };
    }
    const error =
      result.reason === "not_found"
        ? ORDER_NOT_FOUND_MESSAGE
        : result.reason === "invalid_transition"
          ? INVALID_TRANSITION_MESSAGE
          : CHANGE_STATUS_FAILED_MESSAGE;
    return { ok: false, error };
  }

  // Cambian la ficha (estado, acciones e historial), la lista y el historial del vehículo.
  revalidateOrderPaths();
  return { ok: true, data: null };
}

async function saveLine(
  workOrderId: string,
  kind: WorkOrderLineKind,
  values: WorkOrderLineFormValues,
  /** Mensaje si la orden (al añadir) o la línea (al editar) ya no existe. */
  notFoundMessage: string,
  save: (input: WorkOrderLineInput) => Promise<SaveWorkOrderLineResult>,
): Promise<WorkOrderLineFormState> {
  const parsed = workOrderLineSchema(kind).safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: INVALID_FORM_MESSAGE,
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }

  let result: SaveWorkOrderLineResult;
  try {
    result = await save(parsed.data);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: SAVE_LINE_FAILED_MESSAGE, values };
  }

  if (!result.ok) {
    const error =
      result.reason === "not_found"
        ? notFoundMessage
        : result.reason === "invalid"
          ? "Los datos de la línea no son válidos. Revísalos y vuelve a intentarlo."
          : result.reason === "locked"
            ? LOCKED_WORK_ORDER_MESSAGE
            : SAVE_LINE_FAILED_MESSAGE;
    return { ok: false, error, values };
  }

  revalidateOrderPaths();
  redirect(`/work-orders/${workOrderId}`);
}

/** Las líneas cambian los totales de la orden, de la lista y del historial del vehículo. */
function revalidateOrderPaths() {
  revalidatePath("/work-orders", "layout");
  revalidatePath("/vehicles", "layout");
}
