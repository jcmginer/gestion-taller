import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { getVehicle } from "@/lib/data/vehicles";
import { formatKilometres, formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Vehículo" };

export default function VehiclePage({ params }: PageProps<"/vehicles/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/vehicles">Volver a vehículos</BackLink>
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando vehículo…
          </p>
        }
      >
        {params.then(({ id }) => (
          <VehicleDetails id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function VehicleDetails({ id }: { id: string }) {
  const vehicle = await getVehicle(id);
  if (!vehicle) {
    notFound();
  }
  const notSet = <span className="text-slate-500">Sin indicar</span>;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-mono text-2xl font-bold break-all">{vehicle.plate}</h1>
          <p className="break-words text-slate-700">
            {vehicle.make} {vehicle.model}
          </p>
        </div>
        <ButtonLink href={`/vehicles/${vehicle.id}/edit`} variant="secondary">
          Editar
        </ButtonLink>
      </div>

      <section
        aria-labelledby="vehicle-data-heading"
        className="rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="vehicle-data-heading" className="text-lg font-semibold">
          Datos del vehículo
        </h2>
        <dl className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DataItem label="Marca">{vehicle.make}</DataItem>
          <DataItem label="Modelo">{vehicle.model}</DataItem>
          <DataItem label="Año">{vehicle.year ?? notSet}</DataItem>
          <DataItem label="Último kilometraje">
            {vehicle.lastMileageKm === null ? notSet : formatKilometres(vehicle.lastMileageKm)}
          </DataItem>
          <DataItem label="Bastidor (VIN)">
            {vehicle.vin ? <span className="font-mono break-all">{vehicle.vin}</span> : notSet}
          </DataItem>
        </dl>
      </section>

      <section
        aria-labelledby="vehicle-customer-heading"
        className="rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="vehicle-customer-heading" className="text-lg font-semibold">
          Cliente
        </h2>
        <div className="mt-2 flex flex-col items-start">
          <Link
            href={`/customers/${vehicle.customer.id}`}
            className="inline-flex min-h-11 items-center font-medium break-words underline underline-offset-2"
          >
            {vehicle.customer.name}
          </Link>
          <a
            href={`tel:+34${vehicle.customer.phone}`}
            className="inline-flex min-h-11 items-center text-slate-700 underline underline-offset-2"
          >
            {formatPhone(vehicle.customer.phone)}
          </a>
        </div>
      </section>

      <section aria-labelledby="vehicle-orders-heading" className="flex flex-col gap-2">
        <h2 id="vehicle-orders-heading" className="text-lg font-semibold">
          Historial de órdenes
        </h2>
        <EmptyState>
          <p>Este vehículo aún no tiene órdenes de reparación.</p>
        </EmptyState>
      </section>
    </>
  );
}

function DataItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
