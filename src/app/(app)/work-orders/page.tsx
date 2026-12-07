import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { WorkOrderCard } from "@/components/work-order-card";
import { WorkOrderStatusBadge } from "@/components/work-order-status-badge";
import { listWorkOrders, type WorkOrderListItem } from "@/lib/data/work-orders";
import { formatEuros } from "@/lib/format";
import { readWorkOrderStatusFilter, WORK_ORDER_STATUS_FILTER_PARAM } from "@/lib/work-order-status";
import {
  formatWorkOrderCount,
  WORK_ORDER_STATUS_LABELS,
  type WorkOrderStatus,
} from "@/lib/work-orders";

export const metadata: Metadata = { title: "Órdenes" };

export default function WorkOrdersPage({ searchParams }: PageProps<"/work-orders">) {
  // El filtro por estado viaja en la URL (?estado=en-taller) y se valida en el servidor.
  const status = searchParams.then((params) =>
    readWorkOrderStatusFilter(params[WORK_ORDER_STATUS_FILTER_PARAM]),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Órdenes</h1>
        <ButtonLink href="/work-orders/new">Nueva orden</ButtonLink>
      </div>

      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando órdenes…
          </p>
        }
      >
        <WorkOrderList status={status} />
      </Suspense>
    </div>
  );
}

async function WorkOrderList({
  status: statusPromise,
}: {
  status: Promise<WorkOrderStatus | null>;
}) {
  const status = await statusPromise;
  const orders = await listWorkOrders(status);

  if (orders.length === 0) {
    return status ? (
      <EmptyState>
        <p>No hay órdenes en estado «{WORK_ORDER_STATUS_LABELS[status]}».</p>
        <ButtonLink href="/work-orders" variant="secondary">
          Ver todas las órdenes
        </ButtonLink>
      </EmptyState>
    ) : (
      <EmptyState>
        <p>Aún no tienes órdenes de reparación.</p>
        <ButtonLink href="/work-orders/new">Abrir la primera orden</ButtonLink>
      </EmptyState>
    );
  }

  return (
    <section aria-label="Lista de órdenes" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {formatWorkOrderCount(orders.length)}
          {status ? ` en estado «${WORK_ORDER_STATUS_LABELS[status]}»` : null}
        </p>
        {status ? (
          <Link
            href="/work-orders"
            className="inline-flex min-h-11 items-center text-sm font-medium underline"
          >
            Ver todas
          </Link>
        ) : null}
      </div>
      <WorkOrderCards orders={orders} />
      <WorkOrderTable orders={orders} />
    </section>
  );
}

/** En móvil y tableta: tarjetas, sin scroll horizontal. */
function WorkOrderCards({ orders }: { orders: WorkOrderListItem[] }) {
  return (
    <ul className="flex flex-col gap-2 lg:hidden">
      {orders.map((order) => (
        <li key={order.id}>
          <WorkOrderCard
            id={order.id}
            code={order.code}
            status={order.status}
            totalCents={order.totalCents}
          >
            <span className="font-mono break-all text-slate-700">{order.vehicle.plate}</span>
            <span className="text-sm break-words text-slate-500">
              Cliente: {order.customer.name}
            </span>
          </WorkOrderCard>
        </li>
      ))}
    </ul>
  );
}

/** En escritorio: tabla. */
function WorkOrderTable({ orders }: { orders: WorkOrderListItem[] }) {
  return (
    <table className="hidden w-full table-fixed border-collapse overflow-hidden rounded-xl bg-white text-left lg:table">
      <thead className="border-b border-slate-200 text-sm text-slate-500">
        <tr>
          <th scope="col" className="w-40 px-4 py-2 font-medium">
            Número
          </th>
          <th scope="col" className="w-40 px-4 py-2 font-medium">
            Matrícula
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Cliente
          </th>
          <th scope="col" className="w-36 px-4 py-2 font-medium">
            Estado
          </th>
          <th scope="col" className="w-36 px-4 py-2 text-right font-medium">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => (
          <tr key={order.id} className="border-b border-slate-100 last:border-b-0">
            <td className="px-4">
              <Link
                href={`/work-orders/${order.id}`}
                className="flex min-h-11 items-center font-mono font-semibold underline-offset-2 hover:underline"
              >
                {order.code}
              </Link>
            </td>
            <td className="px-4 font-mono break-all">{order.vehicle.plate}</td>
            <td className="px-4 break-words">{order.customer.name}</td>
            <td className="px-4">
              <WorkOrderStatusBadge status={order.status} />
            </td>
            <td className="px-4 text-right font-semibold">{formatEuros(order.totalCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
