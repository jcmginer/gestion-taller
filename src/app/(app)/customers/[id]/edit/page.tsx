import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { getCustomer } from "@/lib/data/customers";
import { updateCustomerAction } from "../../actions";
import { CustomerForm } from "../../customer-form";

export const metadata: Metadata = { title: "Editar cliente" };

export default function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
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
          <EditCustomer id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function EditCustomer({ id }: { id: string }) {
  const customer = await getCustomer(id);
  if (!customer) {
    notFound();
  }
  const customerHref = `/customers/${customer.id}`;

  return (
    <>
      <BackLink href={customerHref}>Volver a la ficha</BackLink>
      <h1 className="text-2xl font-bold">Editar cliente</h1>
      <CustomerForm
        action={updateCustomerAction.bind(null, customer.id)}
        initialValues={{
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? "",
          taxId: customer.taxId ?? "",
          notes: customer.notes ?? "",
        }}
        submitLabel="Guardar cambios"
        pendingLabel="Guardando…"
        cancelHref={customerHref}
      />
    </>
  );
}
