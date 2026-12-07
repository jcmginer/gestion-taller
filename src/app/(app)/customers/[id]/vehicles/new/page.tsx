import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { getCustomer } from "@/lib/data/customers";
import { EMPTY_VEHICLE_FORM_VALUES } from "@/lib/vehicles";
import { createVehicleAction } from "@/app/(app)/vehicles/actions";
import { VehicleForm } from "@/app/(app)/vehicles/vehicle-form";

export const metadata: Metadata = { title: "Nuevo vehículo" };

export default function NewVehiclePage({ params }: PageProps<"/customers/[id]/vehicles/new">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando cliente…
          </p>
        }
      >
        {params.then(({ id }) => (
          <NewVehicle customerId={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function NewVehicle({ customerId }: { customerId: string }) {
  const customer = await getCustomer(customerId);
  if (!customer) {
    notFound();
  }
  const customerHref = `/customers/${customer.id}`;

  return (
    <>
      <BackLink href={customerHref}>Volver al cliente</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Nuevo vehículo</h1>
        <p className="break-words text-slate-600">Cliente: {customer.name}</p>
      </div>
      <VehicleForm
        action={createVehicleAction.bind(null, customer.id)}
        initialValues={EMPTY_VEHICLE_FORM_VALUES}
        submitLabel="Añadir vehículo"
        pendingLabel="Guardando…"
        cancelHref={customerHref}
      />
    </>
  );
}
