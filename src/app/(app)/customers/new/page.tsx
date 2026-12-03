import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import type { CustomerFormValues } from "@/lib/customers";
import { createCustomerAction } from "../actions";
import { CustomerForm } from "../customer-form";

export const metadata: Metadata = { title: "Nuevo cliente" };

const EMPTY_VALUES: CustomerFormValues = { name: "", phone: "", email: "", taxId: "", notes: "" };

export default function NewCustomerPage() {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/customers">Volver a clientes</BackLink>
      <h1 className="text-2xl font-bold">Nuevo cliente</h1>
      <CustomerForm
        action={createCustomerAction}
        initialValues={EMPTY_VALUES}
        submitLabel="Dar de alta"
        pendingLabel="Guardando…"
        cancelHref="/customers"
      />
    </div>
  );
}
