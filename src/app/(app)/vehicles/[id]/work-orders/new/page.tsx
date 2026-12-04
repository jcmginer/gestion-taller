import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { getVehicle } from "@/lib/data/vehicles";
import { formatKilometres } from "@/lib/format";
import { EMPTY_WORK_ORDER_FORM_VALUES } from "@/lib/work-orders";
import { createWorkOrderAction } from "@/app/(app)/work-orders/actions";
import { WorkOrderForm } from "@/app/(app)/work-orders/work-order-form";

export const metadata: Metadata = { title: "Nueva orden" };

export default function NewWorkOrderPage({ params }: PageProps<"/vehicles/[id]/work-orders/new">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando vehículo…
          </p>
        }
      >
        {params.then(({ id }) => (
          <NewWorkOrder vehicleId={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function NewWorkOrder({ vehicleId }: { vehicleId: string }) {
  const vehicle = await getVehicle(vehicleId);
  if (!vehicle) {
    notFound();
  }
  const vehicleHref = `/vehicles/${vehicle.id}`;

  return (
    <>
      <BackLink href={vehicleHref}>Volver al vehículo</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Nueva orden</h1>
        <p className="break-words text-slate-700">
          <span className="font-mono font-semibold break-all">{vehicle.plate}</span> ·{" "}
          {vehicle.make} {vehicle.model}
        </p>
        <p className="break-words text-slate-600">Cliente: {vehicle.customer.name}</p>
      </div>
      <WorkOrderForm
        action={createWorkOrderAction.bind(null, vehicle.id)}
        initialValues={EMPTY_WORK_ORDER_FORM_VALUES}
        lastMileage={
          vehicle.lastMileageKm === null ? null : formatKilometres(vehicle.lastMileageKm)
        }
        cancelHref={vehicleHref}
      />
    </>
  );
}
