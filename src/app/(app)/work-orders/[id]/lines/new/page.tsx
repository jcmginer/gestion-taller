import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ButtonLink } from "@/components/button-link";
import { getWorkOrder } from "@/lib/data/work-orders";
import { getCurrentWorkshop } from "@/lib/data/workshops";
import { centsToInput } from "@/lib/money";
import { isWorkOrderLocked } from "@/lib/work-order-status";
import { lineKindSchema, type WorkOrderLineKind } from "@/lib/work-orders";
import { createWorkOrderLineAction } from "../../../actions";
import { LockedWorkOrderNotice } from "../../../locked-work-order-notice";
import { WorkOrderLineForm } from "../../../work-order-line-form";

export const metadata: Metadata = { title: "Añadir línea" };

const TITLES: Record<WorkOrderLineKind, string> = {
  labour: "Añadir mano de obra",
  part: "Añadir recambio",
};

export default function NewWorkOrderLinePage({
  params,
  searchParams,
}: PageProps<"/work-orders/[id]/lines/new">) {
  // El tipo de línea llega en la URL (?kind=labour o ?kind=part).
  const request = Promise.all([params, searchParams]).then(([{ id }, query]) => ({
    id,
    kind: lineKindSchema.safeParse(Array.isArray(query.kind) ? query.kind[0] : query.kind),
  }));

  return (
    <div className="flex flex-col gap-4">
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando orden…
          </p>
        }
      >
        {request.then(({ id, kind }) =>
          kind.success ? <NewLine orderId={id} kind={kind.data} /> : <UnknownKind orderId={id} />,
        )}
      </Suspense>
    </div>
  );
}

async function NewLine({ orderId, kind }: { orderId: string; kind: WorkOrderLineKind }) {
  const [order, workshop] = await Promise.all([getWorkOrder(orderId), getCurrentWorkshop()]);
  if (!order) {
    notFound();
  }
  const orderHref = `/work-orders/${order.id}`;
  if (isWorkOrderLocked(order.status)) {
    return <LockedWorkOrderNotice orderHref={orderHref} />;
  }
  const hourlyRate = workshop.defaultHourlyRateCents;
  const priceHint =
    kind === "labour"
      ? hourlyRate === null
        ? "En euros. Puedes fijar un precio por hora en Ajustes del taller."
        : "En euros. Es el precio por hora del taller; puedes cambiarlo para esta línea."
      : undefined;

  return (
    <>
      <BackLink href={orderHref}>Volver a la orden</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{TITLES[kind]}</h1>
        <p className="font-mono text-slate-600">{order.code}</p>
      </div>
      <WorkOrderLineForm
        // Al pasar de mano de obra a recambio (misma ruta, otro ?kind=) se monta un formulario nuevo.
        key={kind}
        kind={kind}
        action={createWorkOrderLineAction.bind(null, order.id, kind)}
        initialValues={{
          description: "",
          reference: "",
          quantity: "",
          unitPrice: kind === "labour" && hourlyRate !== null ? centsToInput(hourlyRate) : "",
        }}
        priceHint={priceHint}
        submitLabel="Añadir línea"
        cancelHref={orderHref}
      />
    </>
  );
}

function UnknownKind({ orderId }: { orderId: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">Tipo de línea no válido</h1>
      <p className="text-slate-600">Elige «Añadir mano de obra» o «Añadir recambio» en la orden.</p>
      <ButtonLink href={`/work-orders/${encodeURIComponent(orderId)}`} variant="secondary">
        Volver a la orden
      </ButtonLink>
    </div>
  );
}
