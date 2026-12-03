import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { SearchForm } from "@/components/search-form";
import { VehicleCards } from "@/components/vehicle-cards";
import { listVehicles } from "@/lib/data/vehicles";
import { readSearchQuery } from "@/lib/search";

export const metadata: Metadata = { title: "Nueva orden" };

/** Primer paso de una orden desde «Órdenes»: buscar el vehículo por matrícula (D-26). */
export default function NewWorkOrderSearchPage({ searchParams }: PageProps<"/work-orders/new">) {
  // La búsqueda viaja en la URL (?q=), como en la lista de vehículos.
  const query = searchParams.then((params) => readSearchQuery(params.q));

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/work-orders">Volver a órdenes</BackLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Nueva orden</h1>
        <p className="text-sm text-slate-600">
          Busca el vehículo por su matrícula, completa o parcial, y elígelo.
        </p>
      </div>

      <Suspense fallback={<PlateSearchForm query="" />}>
        <PlateSearch query={query} />
      </Suspense>

      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Buscando vehículos…
          </p>
        }
      >
        <VehicleResults query={query} />
      </Suspense>
    </div>
  );
}

async function PlateSearch({ query }: { query: Promise<string> }) {
  return <PlateSearchForm query={await query} />;
}

function PlateSearchForm({ query }: { query: string }) {
  return (
    <SearchForm
      action="/work-orders/new"
      id="work-order-vehicle-search"
      label="Matrícula del vehículo"
      query={query}
      autoCapitalize="characters"
    />
  );
}

async function VehicleResults({ query: queryPromise }: { query: Promise<string> }) {
  const query = await queryPromise;
  if (!query) {
    return null;
  }
  const vehicles = await listVehicles(query);

  if (vehicles.length === 0) {
    return (
      <EmptyState>
        <p>No hay vehículos con una matrícula que contenga «{query}».</p>
        <p className="text-sm">
          Si es un vehículo nuevo, dalo de alta desde la ficha de su cliente.
        </p>
        <ButtonLink href="/customers" variant="secondary">
          Ir a clientes
        </ButtonLink>
      </EmptyState>
    );
  }

  return (
    <section aria-label="Vehículos encontrados" className="flex flex-col gap-3">
      <p className="text-sm text-slate-600">
        {vehicles.length === 1 ? "1 vehículo" : `${vehicles.length} vehículos`} para «{query}».
        Elige uno para abrir la orden.
      </p>
      <VehicleCards
        vehicles={vehicles}
        hrefFor={(vehicle) => `/vehicles/${vehicle.id}/work-orders/new`}
      />
    </section>
  );
}
