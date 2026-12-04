import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { getWorkOrderLine } from "@/lib/data/work-orders";
import { centsToInput } from "@/lib/money";
import { hundredthsToInput } from "@/lib/decimal";
import { isWorkOrderLocked } from "@/lib/work-order-status";
import { LINE_KIND_LABELS } from "@/lib/work-orders";
import { deleteWorkOrderLineAction, updateWorkOrderLineAction } from "../../../../actions";
import { DeleteLineButton } from "../../../../delete-line-button";
import { LockedWorkOrderNotice } from "../../../../locked-work-order-notice";
import { WorkOrderLineForm } from "../../../../work-order-line-form";

export const metadata: Metadata = { title: "Editar línea" };

export default function EditWorkOrderLinePage({
  params,
}: PageProps<"/work-orders/[id]/lines/[lineId]/edit">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando línea…
          </p>
        }
      >
        {params.then(({ id, lineId }) => (
          <EditLine orderId={id} lineId={lineId} />
        ))}
      </Suspense>
    </div>
  );
}

async function EditLine({ orderId, lineId }: { orderId: string; lineId: string }) {
  const line = await getWorkOrderLine(orderId, lineId);
  if (!line) {
    notFound();
  }
  const orderHref = `/work-orders/${orderId}`;
  if (isWorkOrderLocked(line.orderStatus)) {
    return <LockedWorkOrderNotice orderHref={orderHref} />;
  }

  return (
    <>
      <BackLink href={orderHref}>Volver a la orden</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Editar línea</h1>
        <p className="text-slate-600">{LINE_KIND_LABELS[line.kind]}</p>
      </div>
      <WorkOrderLineForm
        kind={line.kind}
        action={updateWorkOrderLineAction.bind(null, orderId, line.id)}
        initialValues={{
          description: line.description,
          reference: line.reference ?? "",
          quantity: hundredthsToInput(line.quantityHundredths),
          unitPrice: centsToInput(line.unitPriceCents),
        }}
        submitLabel="Guardar cambios"
        cancelHref={orderHref}
      />
      <section
        aria-labelledby="delete-line-heading"
        className="flex max-w-xl flex-col gap-2 border-t border-slate-200 pt-4"
      >
        <h2 id="delete-line-heading" className="text-lg font-semibold">
          Borrar la línea
        </h2>
        <p className="text-sm text-slate-600">
          La línea desaparece de la orden y se recalculan los totales.
        </p>
        <DeleteLineButton action={deleteWorkOrderLineAction.bind(null, orderId, line.id)} />
      </section>
    </>
  );
}
