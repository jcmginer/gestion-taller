import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { getVehicle } from "@/lib/data/vehicles";
import { updateVehicleAction } from "../../actions";
import { VehicleForm } from "../../vehicle-form";

export const metadata: Metadata = { title: "Editar vehículo" };

export default function EditVehiclePage({ params }: PageProps<"/vehicles/[id]/edit">) {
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
          <EditVehicle id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function EditVehicle({ id }: { id: string }) {
  const vehicle = await getVehicle(id);
  if (!vehicle) {
    notFound();
  }
  const vehicleHref = `/vehicles/${vehicle.id}`;

  return (
    <>
      <BackLink href={vehicleHref}>Volver a la ficha</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Editar vehículo</h1>
        <p className="break-words text-slate-600">Cliente: {vehicle.customer.name}</p>
      </div>
      <VehicleForm
        action={updateVehicleAction.bind(null, vehicle.id)}
        initialValues={{
          plate: vehicle.plate,
          make: vehicle.make,
          model: vehicle.model,
          year: vehicle.year === null ? "" : String(vehicle.year),
          vin: vehicle.vin ?? "",
          mileage: vehicle.lastMileageKm === null ? "" : String(vehicle.lastMileageKm),
        }}
        submitLabel="Guardar cambios"
        pendingLabel="Guardando…"
        cancelHref={vehicleHref}
      />
    </>
  );
}
