import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { SearchForm } from "@/components/search-form";
import { listVehicles, type VehicleListItem } from "@/lib/data/vehicles";
import { readSearchQuery } from "@/lib/search";

export const metadata: Metadata = { title: "Vehículos" };

export default function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  // La búsqueda viaja en la URL (?q=) para poder compartirla y volver atrás.
  const query = searchParams.then((params) => readSearchQuery(params.q));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Vehículos</h1>
        <p className="text-sm text-slate-600">
          Los vehículos se dan de alta desde la ficha de su cliente.
        </p>
      </div>

      <Suspense fallback={<VehicleSearchForm query="" />}>
        <VehicleSearch query={query} />
      </Suspense>

      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando vehículos…
          </p>
        }
      >
        <VehicleList query={query} />
      </Suspense>
    </div>
  );
}

async function VehicleSearch({ query }: { query: Promise<string> }) {
  return <VehicleSearchForm query={await query} />;
}

function VehicleSearchForm({ query }: { query: string }) {
  return (
    <SearchForm
      action="/vehicles"
      id="vehicle-search"
      label="Buscar por matrícula"
      query={query}
      autoCapitalize="characters"
    />
  );
}

async function VehicleList({ query: queryPromise }: { query: Promise<string> }) {
  const query = await queryPromise;
  const vehicles = await listVehicles(query);

  if (vehicles.length === 0) {
    return query ? (
      <EmptyState>
        <p>No hay vehículos con una matrícula que contenga «{query}».</p>
        <ButtonLink href="/vehicles" variant="secondary">
          Ver todos los vehículos
        </ButtonLink>
      </EmptyState>
    ) : (
      <EmptyState>
        <p>Aún no tienes vehículos. Añádelos desde la ficha de cada cliente.</p>
        <ButtonLink href="/customers">Ir a clientes</ButtonLink>
      </EmptyState>
    );
  }

  return (
    <section aria-label="Lista de vehículos" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {vehicles.length === 1 ? "1 vehículo" : `${vehicles.length} vehículos`}
          {query ? ` para «${query}»` : null}
        </p>
        {query ? (
          <Link
            href="/vehicles"
            className="inline-flex min-h-11 items-center text-sm font-medium underline"
          >
            Ver todos
          </Link>
        ) : null}
      </div>
      <VehicleCards vehicles={vehicles} />
      <VehicleTable vehicles={vehicles} />
    </section>
  );
}

/** En móvil y tableta: tarjetas, sin scroll horizontal. */
function VehicleCards({ vehicles }: { vehicles: VehicleListItem[] }) {
  return (
    <ul className="flex flex-col gap-2 lg:hidden">
      {vehicles.map((vehicle) => (
        <li key={vehicle.id}>
          <Link
            href={`/vehicles/${vehicle.id}`}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50"
          >
            <span className="font-mono text-lg font-semibold break-all">{vehicle.plate}</span>
            <span className="break-words text-slate-700">
              {vehicle.make} {vehicle.model}
            </span>
            <span className="text-sm break-words text-slate-500">
              Cliente: {vehicle.customer.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** En escritorio: tabla. */
function VehicleTable({ vehicles }: { vehicles: VehicleListItem[] }) {
  return (
    <table className="hidden w-full table-fixed border-collapse overflow-hidden rounded-xl bg-white text-left lg:table">
      <thead className="border-b border-slate-200 text-sm text-slate-500">
        <tr>
          <th scope="col" className="w-48 px-4 py-2 font-medium">
            Matrícula
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Marca y modelo
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Cliente
          </th>
        </tr>
      </thead>
      <tbody>
        {vehicles.map((vehicle) => (
          <tr key={vehicle.id} className="border-b border-slate-100 last:border-b-0">
            <td className="px-4">
              <Link
                href={`/vehicles/${vehicle.id}`}
                className="flex min-h-11 items-center font-mono font-semibold break-all underline-offset-2 hover:underline"
              >
                {vehicle.plate}
              </Link>
            </td>
            <td className="px-4 break-words">
              {vehicle.make} {vehicle.model}
            </td>
            <td className="px-4">
              <Link
                href={`/customers/${vehicle.customer.id}`}
                className="flex min-h-11 items-center break-words text-slate-700 underline underline-offset-2"
              >
                {vehicle.customer.name}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
