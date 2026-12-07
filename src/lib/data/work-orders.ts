import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { vehicleIdSchema } from "@/lib/vehicles";
import { isWorkOrderStatus } from "@/lib/work-order-status";
import {
  calculateTotals,
  formatWorkOrderNumber,
  lineAmountCents,
  type WorkOrderInput,
  type WorkOrderLineInput,
  type WorkOrderLineKind,
  type WorkOrderStatus,
  type WorkOrderTotals,
  workOrderIdSchema,
  workOrderLineIdSchema,
} from "@/lib/work-orders";
import { requireUser } from "./auth";
import {
  PG_CHECK_VIOLATION,
  PG_FOREIGN_KEY_VIOLATION,
  PG_NO_DATA_FOUND,
  WORK_ORDER_INVALID_TRANSITION,
  WORK_ORDER_LOCKED,
  WORK_ORDER_MILEAGE_BELOW_PREVIOUS,
  WORK_ORDER_STATUS_CHANGED,
} from "./postgres-errors";
import { getCurrentWorkshopId } from "./workshops";

/** Lo que muestra la lista de órdenes del taller. */
export type WorkOrderListItem = {
  id: string;
  /** Número para mostrar: «OR-2026-0001». */
  code: string;
  status: WorkOrderStatus;
  vehicle: { id: string; plate: string };
  customer: { id: string; name: string };
  totalCents: number;
};

/** Lo que muestra el historial de órdenes de un vehículo. */
export type VehicleWorkOrder = {
  id: string;
  code: string;
  status: WorkOrderStatus;
  createdAt: string;
  mileageKm: number;
  totalCents: number;
};

export type WorkOrderLine = {
  id: string;
  kind: WorkOrderLineKind;
  description: string;
  reference: string | null;
  quantityHundredths: number;
  unitPriceCents: number;
  /** Importe de la línea sin IVA, redondeado al céntimo. */
  amountCents: number;
};

/** Un registro del historial de estados: el alta («presupuestada») o un cambio de estado. */
export type WorkOrderStatusChange = {
  id: number;
  status: WorkOrderStatus;
  changedAt: string;
};

/** Lo que muestra la ficha de la orden. */
export type WorkOrder = {
  id: string;
  code: string;
  status: WorkOrderStatus;
  description: string;
  mileageKm: number;
  lowerMileageConfirmed: boolean;
  createdAt: string;
  vehicle: { id: string; plate: string; make: string; model: string };
  customer: { id: string; name: string; phone: string };
  lines: WorkOrderLine[];
  totals: WorkOrderTotals;
  /** Historial de estados, del más antiguo al más reciente. */
  statusChanges: WorkOrderStatusChange[];
};

/** Lo que necesita el documento imprimible (presupuesto u orden de reparación). */
export type PrintableWorkOrder = {
  code: string;
  status: WorkOrderStatus;
  description: string;
  mileageKm: number;
  /** Alta de la orden: fecha del presupuesto. */
  createdAt: string;
  /** Cambio a «en taller» según el historial, o `null` si aún no ha entrado. */
  workshopEntryAt: string | null;
  vehicle: { plate: string; make: string; model: string };
  customer: { name: string; taxId: string | null; phone: string };
  lines: WorkOrderLine[];
  totals: WorkOrderTotals;
};

/** Línea que se va a editar, con el estado de su orden (para saber si está bloqueada). */
export type EditableWorkOrderLine = WorkOrderLine & { orderStatus: WorkOrderStatus };

export type CreateWorkOrderResult =
  | { ok: true; id: string }
  | { ok: false; reason: "mileage_below_previous"; lastMileageKm: number | null }
  | { ok: false; reason: "vehicle_not_found" | "invalid" | "failed" };

export type SaveWorkOrderLineResult =
  { ok: true } | { ok: false; reason: "not_found" | "invalid" | "locked" | "failed" };

export type ChangeWorkOrderStatusResult =
  | { ok: true }
  /** La orden ya no estaba en el estado esperado; `currentStatus` es el que tiene ahora. */
  | { ok: false; reason: "status_changed"; currentStatus: WorkOrderStatus | null }
  | { ok: false; reason: "not_found" | "invalid_transition" | "failed" };

const LINE_COLUMNS =
  "id, kind, description, reference, quantity_hundredths, unit_price_cents, created_at";
const LIST_COLUMNS =
  "id, year, number, status, vehicle:vehicles(id, plate, customer:customers(id, name)), lines:work_order_lines(quantity_hundredths, unit_price_cents)";
const VEHICLE_ORDER_COLUMNS =
  "id, year, number, status, created_at, mileage_km, lines:work_order_lines(quantity_hundredths, unit_price_cents)";
const DETAIL_COLUMNS = `id, year, number, status, description, mileage_km, lower_mileage_confirmed, created_at, vehicle:vehicles(id, plate, make, model, customer:customers(id, name, phone)), lines:work_order_lines(${LINE_COLUMNS}), status_changes:work_order_status_changes(id, status, changed_at)`;

const PRINT_COLUMNS = `year, number, status, description, mileage_km, created_at, vehicle:vehicles(plate, make, model, customer:customers(name, tax_id, phone)), lines:work_order_lines(${LINE_COLUMNS}), entries:work_order_status_changes(status, changed_at)`;

type LineAmountRow = { quantity_hundredths: number; unit_price_cents: number };

function totalsOf(lines: LineAmountRow[]): WorkOrderTotals {
  return calculateTotals(
    lines.map((line) => ({
      quantityHundredths: line.quantity_hundredths,
      unitPriceCents: line.unit_price_cents,
    })),
  );
}

/**
 * Órdenes del taller del usuario, de la más reciente a la más antigua; solo las del estado
 * indicado si se pasa uno. RLS garantiza que solo se ven las del propio taller.
 */
export async function listWorkOrders(
  status: WorkOrderStatus | null = null,
): Promise<WorkOrderListItem[]> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("work_orders").select(LIST_COLUMNS);
  if (status !== null) {
    if (!isWorkOrderStatus(status)) {
      return [];
    }
    query = query.eq("status", status);
  }
  const { data, error } = await query
    .order("year", { ascending: false })
    .order("number", { ascending: false });
  if (error) {
    throw new Error("No se han podido cargar las órdenes.", { cause: error });
  }
  return data.map((row) => ({
    id: row.id,
    code: formatWorkOrderNumber(row.year, row.number),
    status: row.status,
    vehicle: { id: row.vehicle.id, plate: row.vehicle.plate },
    customer: row.vehicle.customer,
    totalCents: totalsOf(row.lines).totalCents,
  }));
}

/** Órdenes de un vehículo del taller del usuario, de la más reciente a la más antigua. */
export async function listVehicleWorkOrders(vehicleId: string): Promise<VehicleWorkOrder[]> {
  await requireUser();
  if (!vehicleIdSchema.safeParse(vehicleId).success) {
    return [];
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_orders")
    .select(VEHICLE_ORDER_COLUMNS)
    .eq("vehicle_id", vehicleId)
    .order("year", { ascending: false })
    .order("number", { ascending: false });
  if (error) {
    throw new Error("No se han podido cargar las órdenes del vehículo.", { cause: error });
  }
  return data.map((row) => ({
    id: row.id,
    code: formatWorkOrderNumber(row.year, row.number),
    status: row.status,
    createdAt: row.created_at,
    mileageKm: row.mileage_km,
    totalCents: totalsOf(row.lines).totalCents,
  }));
}

/** Orden del taller del usuario con sus líneas y totales, o `null` si no existe o es de otro taller. */
export async function getWorkOrder(id: string): Promise<WorkOrder | null> {
  await requireUser();
  if (!workOrderIdSchema.safeParse(id).success) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_orders")
    .select(DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error("No se ha podido cargar la orden.", { cause: error });
  }
  if (!data) {
    return null;
  }
  // El historial, del más antiguo al más reciente (el id crece con cada registro).
  const statusChanges = [...data.status_changes]
    .sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at) || a.id - b.id)
    .map((change) => ({ id: change.id, status: change.status, changedAt: change.changed_at }));
  const lines = sortLines(data.lines);
  const { customer, ...vehicle } = data.vehicle;
  return {
    id: data.id,
    code: formatWorkOrderNumber(data.year, data.number),
    status: data.status,
    description: data.description,
    mileageKm: data.mileage_km,
    lowerMileageConfirmed: data.lower_mileage_confirmed,
    createdAt: data.created_at,
    vehicle,
    customer,
    lines: lines.map(toLine),
    totals: totalsOf(lines),
    statusChanges,
  };
}

/**
 * Orden del taller del usuario lista para imprimir, con solo los datos que salen en el
 * documento, o `null` si no existe o es de otro taller (RLS).
 */
export async function getPrintableWorkOrder(id: string): Promise<PrintableWorkOrder | null> {
  await requireUser();
  if (!workOrderIdSchema.safeParse(id).success) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_orders")
    .select(PRINT_COLUMNS)
    .eq("id", id)
    // Del historial solo hace falta el cambio a «en taller» (fecha de entrada).
    .eq("entries.status", "in_progress")
    .maybeSingle();
  if (error) {
    throw new Error("No se ha podido cargar la orden.", { cause: error });
  }
  if (!data) {
    return null;
  }
  const lines = sortLines(data.lines);
  const { customer, ...vehicle } = data.vehicle;
  return {
    code: formatWorkOrderNumber(data.year, data.number),
    status: data.status,
    description: data.description,
    mileageKm: data.mileage_km,
    createdAt: data.created_at,
    workshopEntryAt: earliest(data.entries.map((entry) => entry.changed_at)),
    vehicle,
    customer: { name: customer.name, taxId: customer.tax_id, phone: customer.phone },
    lines: lines.map(toLine),
    totals: totalsOf(lines),
  };
}

/**
 * Línea de una orden del taller del usuario, con el estado de su orden, o `null` si no existe,
 * es de otra orden o de otro taller.
 */
export async function getWorkOrderLine(
  workOrderId: string,
  lineId: string,
): Promise<EditableWorkOrderLine | null> {
  await requireUser();
  if (
    !workOrderIdSchema.safeParse(workOrderId).success ||
    !workOrderLineIdSchema.safeParse(lineId).success
  ) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_lines")
    .select(`${LINE_COLUMNS}, order:work_orders(status)`)
    .eq("id", lineId)
    .eq("work_order_id", workOrderId)
    .maybeSingle();
  if (error) {
    throw new Error("No se ha podido cargar la línea.", { cause: error });
  }
  return data ? { ...toLine(data), orderStatus: data.order.status } : null;
}

/**
 * Abre una orden presupuestada para un vehículo del taller del usuario.
 * La base de datos asigna el número, comprueba los kilómetros (D-30) y actualiza el último
 * kilometraje del vehículo, todo en la misma transacción.
 */
export async function createWorkOrder(
  vehicleId: string,
  input: WorkOrderInput,
): Promise<CreateWorkOrderResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_work_order", {
    target_vehicle_id: vehicleId,
    order_description: input.description,
    order_mileage_km: input.mileage,
    confirm_lower_mileage: input.confirmLowerMileage,
  });
  if (error) {
    if (error.code === WORK_ORDER_MILEAGE_BELOW_PREVIOUS) {
      const lastMileageKm = /^\d+$/.test(error.details) ? Number(error.details) : null;
      return { ok: false, reason: "mileage_below_previous", lastMileageKm };
    }
    if (error.code === PG_NO_DATA_FOUND || error.code === PG_FOREIGN_KEY_VIOLATION) {
      return { ok: false, reason: "vehicle_not_found" };
    }
    return { ok: false, reason: error.code === PG_CHECK_VIOLATION ? "invalid" : "failed" };
  }
  return { ok: true, id: data };
}

/**
 * Añade una línea a una orden del taller del usuario. Si la orden no existe o es de otro
 * taller, la clave foránea compuesta (orden + taller) lo rechaza y se devuelve `not_found`.
 */
export async function createWorkOrderLine(
  workOrderId: string,
  kind: WorkOrderLineKind,
  input: WorkOrderLineInput,
): Promise<SaveWorkOrderLineResult> {
  const workshopId = await getCurrentWorkshopId();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("work_order_lines").insert({
    workshop_id: workshopId,
    work_order_id: workOrderId,
    kind,
    ...toRow(input),
  });
  if (error) {
    return { ok: false, reason: saveError(error) };
  }
  return { ok: true };
}

/** Modifica una línea de una orden del taller del usuario. Si no existe, no hace nada. */
export async function updateWorkOrderLine(
  workOrderId: string,
  lineId: string,
  input: WorkOrderLineInput,
): Promise<SaveWorkOrderLineResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_lines")
    .update(toRow(input))
    .eq("id", lineId)
    .eq("work_order_id", workOrderId)
    .select("id")
    .maybeSingle();
  if (error) {
    return { ok: false, reason: saveError(error) };
  }
  return data ? { ok: true } : { ok: false, reason: "not_found" };
}

/** Borra una línea de una orden del taller del usuario. Si no existe, no hace nada. */
export async function deleteWorkOrderLine(
  workOrderId: string,
  lineId: string,
): Promise<SaveWorkOrderLineResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_order_lines")
    .delete()
    .eq("id", lineId)
    .eq("work_order_id", workOrderId)
    .select("id")
    .maybeSingle();
  if (error) {
    return { ok: false, reason: error.code === WORK_ORDER_LOCKED ? "locked" : "failed" };
  }
  return data ? { ok: true } : { ok: false, reason: "not_found" };
}

/**
 * Cambia el estado de una orden del taller del usuario de `from` a `to` (D-28).
 * La base de datos comprueba que la orden es del taller, que sigue en `from` (si otra pestaña
 * ya la cambió, devuelve `status_changed`) y que la transición es válida; y registra el cambio
 * con su fecha y hora en la misma transacción.
 */
export async function changeWorkOrderStatus(
  workOrderId: string,
  from: WorkOrderStatus,
  to: WorkOrderStatus,
): Promise<ChangeWorkOrderStatusResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_work_order_status", {
    target_order_id: workOrderId,
    from_status: from,
    to_status: to,
  });
  if (!error) {
    return { ok: true };
  }
  switch (error.code) {
    case WORK_ORDER_STATUS_CHANGED:
      return {
        ok: false,
        reason: "status_changed",
        currentStatus: isWorkOrderStatus(error.details) ? error.details : null,
      };
    case PG_NO_DATA_FOUND:
      return { ok: false, reason: "not_found" };
    case WORK_ORDER_INVALID_TRANSITION:
      return { ok: false, reason: "invalid_transition" };
    default:
      return { ok: false, reason: "failed" };
  }
}

function saveError(error: { code: string }): "not_found" | "invalid" | "locked" | "failed" {
  if (error.code === PG_FOREIGN_KEY_VIOLATION) {
    return "not_found";
  }
  if (error.code === WORK_ORDER_LOCKED) {
    return "locked";
  }
  return error.code === PG_CHECK_VIOLATION ? "invalid" : "failed";
}

function toRow(input: WorkOrderLineInput) {
  return {
    description: input.description,
    reference: input.reference,
    quantity_hundredths: input.quantity,
    unit_price_cents: input.unitPrice,
  };
}

/** La fecha (ISO) más antigua de la lista, o `null` si está vacía. */
function earliest(dates: string[]): string | null {
  return dates.reduce<string | null>(
    (first, date) => (first === null || Date.parse(date) < Date.parse(first) ? date : first),
    null,
  );
}

/** Líneas en el orden en que se añadieron. */
function sortLines<Line extends { id: string; created_at: string }>(lines: Line[]): Line[] {
  return [...lines].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

function toLine(row: {
  id: string;
  kind: WorkOrderLineKind;
  description: string;
  reference: string | null;
  quantity_hundredths: number;
  unit_price_cents: number;
}): WorkOrderLine {
  const quantityHundredths = row.quantity_hundredths;
  const unitPriceCents = row.unit_price_cents;
  return {
    id: row.id,
    kind: row.kind,
    description: row.description,
    reference: row.reference,
    quantityHundredths,
    unitPriceCents,
    amountCents: lineAmountCents({ quantityHundredths, unitPriceCents }),
  };
}
