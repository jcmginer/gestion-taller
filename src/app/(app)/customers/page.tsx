import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink, buttonClasses } from "@/components/button-link";
import { EmptyState } from "@/components/empty-state";
import { readSearchQuery } from "@/lib/customers";
import { type CustomerListItem, listCustomers } from "@/lib/data/customers";
import { formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Clientes" };

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  // La búsqueda viaja en la URL (?q=) para poder compartirla y volver atrás.
  const query = searchParams.then((params) => readSearchQuery(params.q));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Clientes</h1>
        <ButtonLink href="/customers/new">Nuevo cliente</ButtonLink>
      </div>

      <Suspense fallback={<CustomerSearchForm query="" />}>
        <CustomerSearch query={query} />
      </Suspense>

      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando clientes…
          </p>
        }
      >
        <CustomerList query={query} />
      </Suspense>
    </div>
  );
}

async function CustomerSearch({ query }: { query: Promise<string> }) {
  return <CustomerSearchForm query={await query} />;
}

function CustomerSearchForm({ query }: { query: string }) {
  return (
    <Form action="/customers" role="search" className="flex flex-col gap-1">
      <label htmlFor="customer-search" className="text-sm font-medium">
        Buscar por nombre o teléfono
      </label>
      <div className="flex gap-2">
        <input
          // Se vuelve a montar al cambiar la búsqueda para que el cuadro muestre la de la URL.
          key={query}
          id="customer-search"
          name="q"
          type="search"
          defaultValue={query}
          maxLength={100}
          autoComplete="off"
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base"
        />
        <button type="submit" className={`${buttonClasses()} shrink-0`}>
          Buscar
        </button>
      </div>
    </Form>
  );
}

async function CustomerList({ query: queryPromise }: { query: Promise<string> }) {
  const query = await queryPromise;
  const customers = await listCustomers(query);

  if (customers.length === 0) {
    return query ? (
      <EmptyState>
        <p>No hay clientes que coincidan con «{query}».</p>
        <ButtonLink href="/customers" variant="secondary">
          Ver todos los clientes
        </ButtonLink>
      </EmptyState>
    ) : (
      <EmptyState>
        <p>Aún no tienes clientes.</p>
        <ButtonLink href="/customers/new">Dar de alta el primero</ButtonLink>
      </EmptyState>
    );
  }

  return (
    <section aria-label="Lista de clientes" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {customers.length === 1 ? "1 cliente" : `${customers.length} clientes`}
          {query ? ` para «${query}»` : null}
        </p>
        {query ? (
          <Link
            href="/customers"
            className="inline-flex min-h-11 items-center text-sm font-medium underline"
          >
            Ver todos
          </Link>
        ) : null}
      </div>
      <CustomerCards customers={customers} />
      <CustomerTable customers={customers} />
    </section>
  );
}

/** En móvil y tableta: tarjetas, sin scroll horizontal. */
function CustomerCards({ customers }: { customers: CustomerListItem[] }) {
  return (
    <ul className="flex flex-col gap-2 lg:hidden">
      {customers.map((customer) => (
        <li key={customer.id}>
          <Link
            href={`/customers/${customer.id}`}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50"
          >
            <span className="font-semibold break-words">{customer.name}</span>
            <span className="text-slate-700">{formatPhone(customer.phone)}</span>
            {customer.email ? (
              <span className="text-sm break-all text-slate-500">{customer.email}</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** En escritorio: tabla. */
function CustomerTable({ customers }: { customers: CustomerListItem[] }) {
  return (
    <table className="hidden w-full table-fixed border-collapse overflow-hidden rounded-xl bg-white text-left lg:table">
      <thead className="border-b border-slate-200 text-sm text-slate-500">
        <tr>
          <th scope="col" className="px-4 py-2 font-medium">
            Nombre
          </th>
          <th scope="col" className="w-40 px-4 py-2 font-medium">
            Teléfono
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Email
          </th>
        </tr>
      </thead>
      <tbody>
        {customers.map((customer) => (
          <tr key={customer.id} className="border-b border-slate-100 last:border-b-0">
            <td className="px-4">
              <Link
                href={`/customers/${customer.id}`}
                className="flex min-h-11 items-center font-semibold break-words underline-offset-2 hover:underline"
              >
                {customer.name}
              </Link>
            </td>
            <td className="px-4 whitespace-nowrap">{formatPhone(customer.phone)}</td>
            <td className="px-4 break-all text-slate-600">{customer.email ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
