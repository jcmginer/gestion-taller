import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WORK_ORDER_STATUSES } from "@/lib/work-order-status";
import { calculateTotals, formatWorkOrderNumber, type WorkOrderStatus } from "@/lib/work-orders";
import { requireUser } from "./auth";

/** Máximo de órdenes que muestra cada lista del panel. */
export const DASHBOARD_LIST_LIMIT = 10;

/** Una lista del panel: las primeras órdenes y cuántas hay en total en ese estado. */
export type DashboardList<T> = { items: T[]; total: number };

/** Presupuesto pendiente de respuesta (orden presupuestada). */
export type PendingQuote = {
  id: string;
  code: string;
  plate: string;
  customerName: string;
  totalCents: number;
  /** Desde cuándo espera respuesta: el alta de la orden, que nace presupuestada. */
  createdAt: string;
};

/** Coche en taller (orden en taller). */
export type InProgressOrder = {
  id: string;
  code: string;
  plate: string;
  make: string;
  model: string;
  description: string;
};

/** Coche listo para entregar (orden lista), con el teléfono del cliente para avisarle. */
export type ReadyOrder = {
  id: string;
  code: string;
  plate: string;
  customerName: string;
  customerPhone: string;
};

/**
 * Cuántas órdenes del taller del usuario hay en cada estado (los que no tienen ninguna, con 0).
 * Se cuentan en la base de datos (sin traer las órdenes); RLS limita la cuenta al propio taller.
 */
export async function countWorkOrdersByStatus(): Promise<Record<WorkOrderStatus, number>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const counts = await Promise.all(
    WORK_ORDER_STATUSES.map(async (status) => {
      const { count, error } = await supabase
        .from("work_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", status);
      if (error || count === null) {
        throw new Error("No se han podido contar las órdenes.", { cause: error });
      }
      return [status, count] as const;
    }),
  );
  const byStatus: Record<WorkOrderStatus, number> = {
    quoted: 0,
    approved: 0,
    rejected: 0,
    in_progress: 0,
    ready: 0,
    delivered: 0,
  };
  for (const [status, count] of counts) {
    byStatus[status] = count;
  }
  return byStatus;
}

/**
 * Presupuestos pendientes de respuesta del taller del usuario, los más antiguos primero.
 * Solo se traen las líneas de las órdenes que se muestran, para calcular su total.
 */
export async function listPendingQuotes(): Promise<DashboardList<PendingQuote>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("work_orders")
    .select(
      "id, year, number, created_at, vehicle:vehicles(plate, customer:customers(name)), lines:work_order_lines(quantity_hundredths, unit_price_cents)",
      { count: "exact" },
    )
    .eq("status", "quoted")
    .order("created_at", { ascending: true })
    .order("year", { ascending: true })
    .order("number", { ascending: true })
    .limit(DASHBOARD_LIST_LIMIT);
  if (error || count === null) {
    throw new Error("No se han podido cargar los presupuestos pendientes.", { cause: error });
  }
  return {
    total: count,
    items: data.map((row) => ({
      id: row.id,
      code: formatWorkOrderNumber(row.year, row.number),
      plate: row.vehicle.plate,
      customerName: row.vehicle.customer.name,
      createdAt: row.created_at,
      totalCents: calculateTotals(
        row.lines.map((line) => ({
          quantityHundredths: line.quantity_hundredths,
          unitPriceCents: line.unit_price_cents,
        })),
      ).totalCents,
    })),
  };
}

/** Coches en taller del taller del usuario, de la orden más antigua a la más reciente. */
export async function listInProgressOrders(): Promise<DashboardList<InProgressOrder>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("work_orders")
    .select("id, year, number, description, vehicle:vehicles(plate, make, model)", {
      count: "exact",
    })
    .eq("status", "in_progress")
    .order("year", { ascending: true })
    .order("number", { ascending: true })
    .limit(DASHBOARD_LIST_LIMIT);
  if (error || count === null) {
    throw new Error("No se han podido cargar los coches en taller.", { cause: error });
  }
  return {
    total: count,
    items: data.map((row) => ({
      id: row.id,
      code: formatWorkOrderNumber(row.year, row.number),
      plate: row.vehicle.plate,
      make: row.vehicle.make,
      model: row.vehicle.model,
      description: row.description,
    })),
  };
}

/** Coches listos para entregar del taller del usuario, de la orden más antigua a la más reciente. */
export async function listReadyOrders(): Promise<DashboardList<ReadyOrder>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("work_orders")
    .select("id, year, number, vehicle:vehicles(plate, customer:customers(name, phone))", {
      count: "exact",
    })
    .eq("status", "ready")
    .order("year", { ascending: true })
    .order("number", { ascending: true })
    .limit(DASHBOARD_LIST_LIMIT);
  if (error || count === null) {
    throw new Error("No se han podido cargar los coches listos para entregar.", { cause: error });
  }
  return {
    total: count,
    items: data.map((row) => ({
      id: row.id,
      code: formatWorkOrderNumber(row.year, row.number),
      plate: row.vehicle.plate,
      customerName: row.vehicle.customer.name,
      customerPhone: row.vehicle.customer.phone,
    })),
  };
}
