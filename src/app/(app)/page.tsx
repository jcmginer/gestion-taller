import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { buttonClasses, ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { SectionErrorBoundary } from "@/components/section-error-boundary";
import { VehicleSearchForm } from "@/components/vehicle-search-form";
import { WorkOrderCard } from "@/components/work-order-card";
import {
  countWorkOrdersByStatus,
  type DashboardList,
  listInProgressOrders,
  listPendingQuotes,
  listReadyOrders,
} from "@/lib/data/dashboard";
import { getCurrentWorkshop } from "@/lib/data/workshops";
import { formatDate, formatDaysAgo, formatEuros, formatPhone, phoneHref } from "@/lib/format";
import { WORK_ORDER_STATUSES, workOrdersByStatusHref } from "@/lib/work-order-status";
import {
  formatWorkOrderCount,
  WORK_ORDER_STATUS_LABELS,
  type WorkOrderStatus,
} from "@/lib/work-orders";

export const metadata: Metadata = { title: "Panel" };

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Panel</h1>

      <VehicleSearchForm />

      <DashboardSection
        id="status-counts"
        title="Órdenes por estado"
        loading="Cargando el recuento de órdenes…"
        error="No se ha podido cargar el recuento de órdenes."
      >
        <StatusCounts />
      </DashboardSection>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardSection
          id="pending-quotes"
          title="Presupuestos pendientes"
          loading="Cargando presupuestos pendientes…"
          error="No se han podido cargar los presupuestos pendientes."
        >
          <PendingQuotes />
        </DashboardSection>
        <DashboardSection
          id="in-progress"
          title="Coches en taller"
          loading="Cargando coches en taller…"
          error="No se han podido cargar los coches en taller."
        >
          <InProgressOrders />
        </DashboardSection>
        <DashboardSection
          id="ready"
          title="Listos para entregar"
          loading="Cargando coches listos para entregar…"
          error="No se han podido cargar los coches listos para entregar."
        >
          <ReadyOrders />
        </DashboardSection>
      </div>

      <SectionErrorBoundary message="No se han podido cargar los datos del taller.">
        <Suspense
          fallback={
            <p role="status" className="text-slate-500">
              Cargando datos del taller…
            </p>
          }
        >
          <WorkshopSummary />
        </Suspense>
      </SectionErrorBoundary>
    </div>
  );
}

type DashboardSectionProps = {
  id: string;
  title: string;
  /** Texto mientras se cargan los datos. */
  loading: string;
  /** Texto si no se han podido cargar. */
  error: string;
  children: ReactNode;
};

/**
 * Apartado del panel con su título. Sus datos se cargan aparte (con su propio aviso de carga)
 * y, si fallan, se muestra el error solo en este apartado: el resto del panel sigue funcionando.
 */
function DashboardSection({ id, title, loading, error, children }: DashboardSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>
      <SectionErrorBoundary message={error}>
        <Suspense
          fallback={
            <p role="status" className="text-slate-500">
              {loading}
            </p>
          }
        >
          {children}
        </Suspense>
      </SectionErrorBoundary>
    </section>
  );
}

async function StatusCounts() {
  const counts = await countWorkOrdersByStatus();
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {WORK_ORDER_STATUSES.map((status) => (
        <li key={status}>
          <Link
            href={workOrdersByStatusHref(status)}
            aria-label={`${WORK_ORDER_STATUS_LABELS[status]}: ${formatWorkOrderCount(counts[status])}`}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-3 hover:bg-slate-50"
          >
            <span className="text-sm text-slate-600">{WORK_ORDER_STATUS_LABELS[status]}</span>
            <span className="text-2xl font-bold">{counts[status]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function PendingQuotes() {
  const quotes = await listPendingQuotes();
  // Después de leer los datos de la sesión: la hora es la de cada petición.
  const now = new Date();
  return (
    <DashboardOrderList
      list={quotes}
      status="quoted"
      empty="No hay presupuestos pendientes."
      seeAllLabel="presupuestos pendientes"
    >
      {quotes.items.map((quote) => (
        <li key={quote.id}>
          <WorkOrderCard id={quote.id} code={quote.code} totalCents={quote.totalCents}>
            <span className="font-mono break-all text-slate-700">{quote.plate}</span>
            <span className="text-sm break-words text-slate-500">
              Cliente: {quote.customerName}
            </span>
            <span className="text-sm text-slate-500">
              Esperando desde el{" "}
              <time dateTime={quote.createdAt}>{formatDate(quote.createdAt)}</time> (
              {formatDaysAgo(quote.createdAt, now)})
            </span>
          </WorkOrderCard>
        </li>
      ))}
    </DashboardOrderList>
  );
}

async function InProgressOrders() {
  const orders = await listInProgressOrders();
  return (
    <DashboardOrderList
      list={orders}
      status="in_progress"
      empty="No hay coches en el taller."
      seeAllLabel="coches en taller"
    >
      {orders.items.map((order) => (
        <li key={order.id}>
          <WorkOrderCard id={order.id} code={order.code}>
            <span className="font-mono break-all text-slate-700">{order.plate}</span>
            <span className="text-sm break-words text-slate-700">
              {order.make} {order.model}
            </span>
            <span className="line-clamp-3 text-sm break-words text-slate-500">
              Avería: {order.description}
            </span>
          </WorkOrderCard>
        </li>
      ))}
    </DashboardOrderList>
  );
}

async function ReadyOrders() {
  const orders = await listReadyOrders();
  return (
    <DashboardOrderList
      list={orders}
      status="ready"
      empty="No hay coches listos para entregar."
      seeAllLabel="coches listos para entregar"
    >
      {orders.items.map((order) => (
        <li key={order.id} className="flex flex-col gap-2">
          <WorkOrderCard id={order.id} code={order.code}>
            <span className="font-mono break-all text-slate-700">{order.plate}</span>
            <span className="text-sm break-words text-slate-500">
              Cliente: {order.customerName}
            </span>
          </WorkOrderCard>
          {/* Fuera de la tarjeta: un enlace no puede ir dentro de otro. */}
          <a
            href={phoneHref(order.customerPhone)}
            aria-label={`Llamar a ${order.customerName}, ${formatPhone(order.customerPhone)}`}
            className={`${buttonClasses("secondary")} w-full`}
          >
            {formatPhone(order.customerPhone)}
          </a>
        </li>
      ))}
    </DashboardOrderList>
  );
}

type DashboardOrderListProps = {
  list: DashboardList<unknown>;
  /** Estado de las órdenes de la lista, para enlazar al listado filtrado. */
  status: WorkOrderStatus;
  /** Texto de la lista vacía. */
  empty: string;
  /** Qué se ve al pulsar «Ver todas», para lectores de pantalla («coches en taller»). */
  seeAllLabel: string;
  /** Las filas (`<li>`). */
  children: ReactNode;
};

/** Lista del panel: sus filas, o el aviso de vacía; y «Ver todas» si hay más de las que se ven. */
function DashboardOrderList({
  list,
  status,
  empty,
  seeAllLabel,
  children,
}: DashboardOrderListProps) {
  if (list.items.length === 0) {
    return (
      <EmptyState>
        <p>{empty}</p>
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">{children}</ul>
      {list.total > list.items.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            {list.items.length} de {formatWorkOrderCount(list.total)}
          </p>
          <ButtonLink
            href={workOrdersByStatusHref(status)}
            variant="secondary"
            aria-label={`Ver todas: ${seeAllLabel}`}
          >
            Ver todas
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}

async function WorkshopSummary() {
  const workshop = await getCurrentWorkshop();
  return (
    <section
      aria-labelledby="workshop-heading"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <h2 id="workshop-heading" className="text-lg font-semibold">
        {workshop.name}
      </h2>
      <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">CIF</dt>
          <dd>{workshop.taxId ?? "Sin indicar"}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Precio por hora (sin IVA)</dt>
          <dd>
            {workshop.defaultHourlyRateCents === null
              ? "Sin indicar"
              : formatEuros(workshop.defaultHourlyRateCents)}
          </dd>
        </div>
      </dl>
      <ButtonLink href="/settings" variant="secondary" className="mt-3">
        Ajustes del taller
      </ButtonLink>
    </section>
  );
}
