import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ButtonLink } from "@/components/button-link";
import { DataItem } from "@/components/data-item";
import { EmptyState } from "@/components/empty-state";
import { WorkOrderStatusBadge } from "@/components/work-order-status-badge";
import {
  getWorkOrder,
  type WorkOrderLine,
  type WorkOrderStatusChange,
} from "@/lib/data/work-orders";
import {
  formatDate,
  formatDateTime,
  formatEuros,
  formatHundredths,
  formatKilometres,
  formatPhone,
  phoneHref,
} from "@/lib/format";
import { isWorkOrderLocked, type WorkOrderStatus } from "@/lib/work-order-status";
import {
  LINE_KIND_LABELS,
  VAT_RATE_PERCENT,
  WORK_ORDER_STATUS_LABELS,
  type WorkOrderTotals,
} from "@/lib/work-orders";
import { changeWorkOrderStatusAction } from "../actions";
import { WorkOrderStatusActions } from "../work-order-status-actions";

export const metadata: Metadata = { title: "Orden" };

export default function WorkOrderPage({ params }: PageProps<"/work-orders/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/work-orders">Volver a órdenes</BackLink>
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando orden…
          </p>
        }
      >
        {params.then(({ id }) => (
          <WorkOrderDetails id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function WorkOrderDetails({ id }: { id: string }) {
  const order = await getWorkOrder(id);
  if (!order) {
    notFound();
  }
  const locked = isWorkOrderLocked(order.status);

  return (
    <>
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        data-testid="work-order-header"
      >
        <h1 className="font-mono text-2xl font-bold">{order.code}</h1>
        <WorkOrderStatusBadge status={order.status} />
      </div>

      <section
        aria-labelledby="work-order-status-heading"
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="work-order-status-heading" className="text-lg font-semibold">
          Estado
        </h2>
        {/* Se monta también con la orden bloqueada: si el último intento falló porque otra
            pestaña la entregó o rechazó, el aviso sigue a la vista junto al estado nuevo. */}
        <WorkOrderStatusActions
          status={order.status}
          action={changeWorkOrderStatusAction.bind(null, order.id)}
          noActions={locked ? <LockedNotice status={order.status} /> : null}
        />
      </section>

      <section
        aria-labelledby="work-order-data-heading"
        className="rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="work-order-data-heading" className="text-lg font-semibold">
          Datos de la orden
        </h2>
        <dl className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DataItem label="Vehículo">
            <Link
              href={`/vehicles/${order.vehicle.id}`}
              className="inline-flex min-h-11 items-center font-mono font-semibold break-all underline underline-offset-2"
            >
              {order.vehicle.plate}
            </Link>
            <span className="block break-words text-slate-700">
              {order.vehicle.make} {order.vehicle.model}
            </span>
          </DataItem>
          <DataItem label="Cliente">
            <Link
              href={`/customers/${order.customer.id}`}
              className="inline-flex min-h-11 items-center font-medium break-words underline underline-offset-2"
            >
              {order.customer.name}
            </Link>
            <a
              href={phoneHref(order.customer.phone)}
              className="flex min-h-11 w-fit items-center text-slate-700 underline underline-offset-2"
            >
              {formatPhone(order.customer.phone)}
            </a>
          </DataItem>
          <DataItem label="Fecha">{formatDate(order.createdAt)}</DataItem>
          <DataItem label="Kilómetros">
            {formatKilometres(order.mileageKm)}
            {order.lowerMileageConfirmed ? (
              <span className="block text-sm text-amber-800">
                Confirmado aunque eran menos que los últimos registrados.
              </span>
            ) : null}
          </DataItem>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-sm text-slate-500">Avería o trabajo a realizar</dt>
            <dd className="break-words whitespace-pre-line">{order.description}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="work-order-lines-heading" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="work-order-lines-heading" className="text-lg font-semibold">
            Líneas
          </h2>
          {locked ? null : (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/work-orders/${order.id}/lines/new?kind=labour`}>
                Añadir mano de obra
              </ButtonLink>
              <ButtonLink href={`/work-orders/${order.id}/lines/new?kind=part`} variant="secondary">
                Añadir recambio
              </ButtonLink>
            </div>
          )}
        </div>
        {order.lines.length === 0 ? (
          <EmptyState>
            <p>
              {locked
                ? "Esta orden no tiene líneas."
                : "Esta orden aún no tiene líneas. Añade la mano de obra y los recambios."}
            </p>
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {order.lines.map((line) => (
              <WorkOrderLineItem key={line.id} orderId={order.id} line={line} editable={!locked} />
            ))}
          </ul>
        )}
      </section>

      <TotalsSummary totals={order.totals} />

      <StatusHistory changes={order.statusChanges} />
    </>
  );
}

/** Aviso de orden bloqueada (D-29): entregada o rechazada. */
function LockedNotice({ status }: { status: WorkOrderStatus }) {
  return (
    <p className="text-slate-700">
      Orden {WORK_ORDER_STATUS_LABELS[status].toLowerCase()}: ya no se pueden cambiar ni la orden ni
      sus líneas.
    </p>
  );
}

/** Historial de estados con la fecha y la hora (en hora de España) de cada cambio. */
function StatusHistory({ changes }: { changes: WorkOrderStatusChange[] }) {
  return (
    <section
      aria-labelledby="work-order-history-heading"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <h2 id="work-order-history-heading" className="text-lg font-semibold">
        Historial de estados
      </h2>
      {changes.length === 0 ? (
        <p className="mt-2 text-slate-600">Aún no hay cambios de estado registrados.</p>
      ) : (
        <ol className="mt-2 flex flex-col divide-y divide-slate-100">
          {changes.map((change) => (
            <li
              key={change.id}
              className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <WorkOrderStatusBadge status={change.status} />
              <time dateTime={change.changedAt} className="text-slate-700">
                {formatDateTime(change.changedAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function WorkOrderLineItem({
  orderId,
  line,
  editable,
}: {
  orderId: string;
  line: WorkOrderLine;
  editable: boolean;
}) {
  const quantity =
    line.kind === "labour"
      ? `${formatHundredths(line.quantityHundredths)} h`
      : formatHundredths(line.quantityHundredths);
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm text-slate-500">{LINE_KIND_LABELS[line.kind]}</span>
        <span className="font-medium break-words">{line.description}</span>
        {line.reference ? (
          <span className="text-sm break-all text-slate-600">Ref.: {line.reference}</span>
        ) : null}
        <span className="text-sm text-slate-600">
          {quantity} × {formatEuros(line.unitPriceCents)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <span className="font-semibold" data-testid="line-amount">
          {formatEuros(line.amountCents)}
        </span>
        {editable ? (
          <ButtonLink
            href={`/work-orders/${orderId}/lines/${line.id}/edit`}
            variant="secondary"
            aria-label={`Editar línea: ${line.description}`}
          >
            Editar
          </ButtonLink>
        ) : null}
      </div>
    </li>
  );
}

/** Base imponible, IVA y total (D-27). */
function TotalsSummary({ totals }: { totals: WorkOrderTotals }) {
  return (
    <section
      aria-labelledby="work-order-totals-heading"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <h2 id="work-order-totals-heading" className="text-lg font-semibold">
        Totales
      </h2>
      <p className="text-sm text-slate-500">Los precios de las líneas no incluyen IVA.</p>
      <dl className="mt-2 flex flex-col gap-1">
        <TotalRow label="Base imponible" cents={totals.baseCents} />
        <TotalRow label={`IVA (${VAT_RATE_PERCENT} %)`} cents={totals.vatCents} />
        <TotalRow label="Total" cents={totals.totalCents} strong />
      </dl>
    </section>
  );
}

function TotalRow({
  label,
  cents,
  strong = false,
}: {
  label: string;
  cents: number;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 ${strong ? "border-t border-slate-200 pt-2 text-lg font-bold" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{formatEuros(cents)}</dd>
    </div>
  );
}
