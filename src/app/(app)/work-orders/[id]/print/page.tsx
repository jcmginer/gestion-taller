import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BackLink } from "@/components/back-link";
import { PrintButton } from "@/components/print-button";
import { WorkOrderTotalsSummary } from "@/components/work-order-totals";
import { getPrintableWorkOrder, type WorkOrderLine } from "@/lib/data/work-orders";
import { getCurrentWorkshop, type Workshop } from "@/lib/data/workshops";
import { formatDate, formatEuros, formatKilometres, formatPhone } from "@/lib/format";
import {
  showsWorkshopEntryDate,
  workOrderDocumentMark,
  workOrderDocumentTitle,
  workOrderDocumentValidity,
} from "@/lib/work-order-document";
import { formatLineQuantity, LINE_KIND_LABELS } from "@/lib/work-orders";

export const metadata: Metadata = { title: "Imprimir orden" };

/** Alinea a la derecha cuando hay sitio (pantalla ancha o papel). */
const END_ON_WIDE = "sm:justify-end print:justify-end";

/**
 * Documento imprimible de la orden: presupuesto u orden de reparación según su estado.
 * Al imprimir (o guardar en PDF) se ocultan la cabecera, la navegación y los botones de la app.
 */
export default function PrintWorkOrderPage({ params }: PageProps<"/work-orders/[id]/print">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-slate-500">
          Cargando documento…
        </p>
      }
    >
      {params.then(({ id }) => (
        <PrintableDocument id={id} />
      ))}
    </Suspense>
  );
}

async function PrintableDocument({ id }: { id: string }) {
  const [order, workshop] = await Promise.all([getPrintableWorkOrder(id), getCurrentWorkshop()]);
  if (!order) {
    notFound();
  }
  const title = workOrderDocumentTitle(order.status);
  const validity = workOrderDocumentValidity(order.status);
  const mark = workOrderDocumentMark(order.status);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={`/work-orders/${id}`}>Volver a la orden</BackLink>
        <PrintButton>Imprimir / Guardar PDF</PrintButton>
      </div>

      <article
        aria-labelledby="document-title"
        className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 print:max-w-none print:rounded-none print:border-0 print:p-0"
      >
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
          <WorkshopDetails workshop={workshop} />
          <div className="flex min-w-0 flex-col gap-1 sm:text-right print:text-right">
            <h1 id="document-title" className="text-2xl font-bold">
              {title}
            </h1>
            {mark ? (
              // Marca visible también en papel: sin `print:hidden` y con borde (no depende
              // de que se impriman los colores de fondo).
              <p
                className="self-start rounded border-2 border-red-700 px-2 py-0.5 text-lg font-bold tracking-wide text-red-700 uppercase sm:self-end print:self-end"
                data-testid="document-mark"
              >
                {mark}
              </p>
            ) : null}
            <dl className="flex flex-col gap-1 text-sm">
              <InlineData label="Número" className={END_ON_WIDE}>
                <span className="font-mono font-semibold">{order.code}</span>
              </InlineData>
              <InlineData label="Fecha del presupuesto" className={END_ON_WIDE}>
                <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
              </InlineData>
              {showsWorkshopEntryDate(order.status) ? (
                <InlineData label="Fecha de entrada en taller" className={END_ON_WIDE}>
                  {order.workshopEntryAt ? (
                    <time dateTime={order.workshopEntryAt}>
                      {formatDate(order.workshopEntryAt)}
                    </time>
                  ) : (
                    "Sin registrar"
                  )}
                </InlineData>
              ) : null}
            </dl>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
          <section aria-labelledby="document-customer-heading" className="min-w-0">
            <h2 id="document-customer-heading" className="text-base font-semibold">
              Cliente
            </h2>
            <dl className="mt-1 flex flex-col gap-1 text-sm">
              <InlineData label="Nombre">{order.customer.name}</InlineData>
              {order.customer.taxId ? (
                <InlineData label="NIF">{order.customer.taxId}</InlineData>
              ) : null}
              <InlineData label="Teléfono">{formatPhone(order.customer.phone)}</InlineData>
            </dl>
          </section>
          <section aria-labelledby="document-vehicle-heading" className="min-w-0">
            <h2 id="document-vehicle-heading" className="text-base font-semibold">
              Vehículo
            </h2>
            <dl className="mt-1 flex flex-col gap-1 text-sm">
              <InlineData label="Matrícula">
                <span className="font-mono font-semibold">{order.vehicle.plate}</span>
              </InlineData>
              <InlineData label="Marca y modelo">
                {order.vehicle.make} {order.vehicle.model}
              </InlineData>
              <InlineData label="Kilómetros">{formatKilometres(order.mileageKm)}</InlineData>
            </dl>
          </section>
        </div>

        <section aria-labelledby="document-description-heading" className="min-w-0">
          <h2 id="document-description-heading" className="text-base font-semibold">
            Avería o trabajo a realizar
          </h2>
          <p className="mt-1 text-sm break-words whitespace-pre-line">{order.description}</p>
        </section>

        <section aria-labelledby="document-lines-heading" className="min-w-0">
          <h2 id="document-lines-heading" className="text-base font-semibold">
            Líneas
          </h2>
          {order.lines.length === 0 ? (
            <p className="mt-1 rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-600">
              Sin líneas
            </p>
          ) : (
            <LinesTable lines={order.lines} />
          )}
        </section>

        <WorkOrderTotalsSummary
          totals={order.totals}
          footer={
            validity ? (
              <p className="mt-3 text-sm font-medium" data-testid="quote-validity">
                {validity}
              </p>
            ) : null
          }
        />
      </article>
    </div>
  );
}

/** Datos del taller que salen en la cabecera del documento (solo los que están rellenos). */
function WorkshopDetails({ workshop }: { workshop: Workshop }) {
  return (
    <section aria-label="Datos del taller" className="flex min-w-0 flex-col gap-1 text-sm">
      <p className="text-lg font-bold break-words">{workshop.name}</p>
      <dl className="flex flex-col gap-1">
        {workshop.taxId ? <InlineData label="CIF">{workshop.taxId}</InlineData> : null}
        {workshop.address ? (
          <InlineData label="Dirección">
            <span className="whitespace-pre-line">{workshop.address}</span>
          </InlineData>
        ) : null}
        {workshop.phone ? (
          <InlineData label="Teléfono">{formatPhone(workshop.phone)}</InlineData>
        ) : null}
        {workshop.email ? (
          <InlineData label="Email">
            <span className="break-all">{workshop.email}</span>
          </InlineData>
        ) : null}
      </dl>
    </section>
  );
}

/** Etiqueta y valor en la misma línea, dentro de un `<dl>`: «Número: OR-2026-0001». */
function InlineData({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-wrap gap-x-1 ${className}`}>
      <dt className="text-slate-500">{label}:</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * Tabla de líneas. En pantallas estrechas solo caben la descripción y el importe: el tipo, la
 * referencia, la cantidad y el precio pasan bajo la descripción (D-20). Al imprimir, en papel
 * A4, se ven todas las columnas y ninguna fila se parte entre dos páginas.
 */
function LinesTable({ lines }: { lines: WorkOrderLine[] }) {
  const column = "hidden px-2 py-2 sm:table-cell print:table-cell";
  return (
    <table className="mt-1 w-full border-collapse text-sm">
      <thead>
        <tr className="border-b border-slate-300 text-left text-slate-600">
          <th scope="col" className={column}>
            Tipo
          </th>
          <th scope="col" className="px-2 py-2">
            Descripción
          </th>
          <th scope="col" className={column}>
            Referencia
          </th>
          <th scope="col" className={`${column} text-right`}>
            Cantidad / horas
          </th>
          <th scope="col" className={`${column} text-right`}>
            Precio unitario
          </th>
          <th scope="col" className="px-2 py-2 text-right">
            Importe sin IVA
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => {
          const quantity = formatLineQuantity(line.kind, line.quantityHundredths);
          const unitPrice = formatEuros(line.unitPriceCents);
          return (
            <tr
              key={line.id}
              className="break-inside-avoid border-b border-slate-200 align-top"
              data-testid="document-line"
            >
              <td className={column}>{LINE_KIND_LABELS[line.kind]}</td>
              <td className="px-2 py-2 wrap-anywhere">
                {line.description}
                <span className="mt-1 block text-slate-600 sm:hidden print:hidden">
                  {LINE_KIND_LABELS[line.kind]}
                  {line.reference ? ` · Ref.: ${line.reference}` : ""} · {quantity} × {unitPrice}
                </span>
              </td>
              <td className={`${column} wrap-anywhere`}>{line.reference ?? ""}</td>
              <td className={`${column} text-right`}>{quantity}</td>
              <td className={`${column} text-right`}>{unitPrice}</td>
              <td className="px-2 py-2 text-right font-medium whitespace-nowrap">
                {formatEuros(line.amountCents)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
