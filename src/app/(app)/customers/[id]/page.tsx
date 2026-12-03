import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { ButtonLink } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { getCustomer } from "@/lib/data/customers";
import { formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Cliente" };

export default function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/customers">Volver a clientes</BackLink>
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando cliente…
          </p>
        }
      >
        {params.then(({ id }) => (
          <CustomerDetails id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function CustomerDetails({ id }: { id: string }) {
  const customer = await getCustomer(id);
  if (!customer) {
    notFound();
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-bold break-words">{customer.name}</h1>
        <ButtonLink href={`/customers/${customer.id}/edit`} variant="secondary">
          Editar
        </ButtonLink>
      </div>

      <section
        aria-labelledby="customer-data-heading"
        className="rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="customer-data-heading" className="text-lg font-semibold">
          Datos del cliente
        </h2>
        <dl className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-slate-500">Teléfono</dt>
            <dd>
              <a
                href={`tel:+34${customer.phone}`}
                className="inline-flex min-h-11 items-center font-medium underline underline-offset-2"
              >
                {formatPhone(customer.phone)}
              </a>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-slate-500">Email</dt>
            <dd className="break-all">
              {customer.email ? (
                <a
                  href={`mailto:${customer.email}`}
                  className="inline-flex min-h-11 items-center underline underline-offset-2"
                >
                  {customer.email}
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center text-slate-500">
                  Sin indicar
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">NIF, NIE o CIF</dt>
            <dd>{customer.taxId ?? <span className="text-slate-500">Sin indicar</span>}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm text-slate-500">Notas</dt>
            <dd className="break-words whitespace-pre-line">
              {customer.notes ?? <span className="text-slate-500">Sin notas</span>}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="customer-vehicles-heading" className="flex flex-col gap-2">
        <h2 id="customer-vehicles-heading" className="text-lg font-semibold">
          Vehículos
        </h2>
        <EmptyState>
          <p>Este cliente aún no tiene vehículos.</p>
        </EmptyState>
      </section>
    </>
  );
}
