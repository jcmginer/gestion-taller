import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentWorkshop } from "@/lib/data/workshops";
import { formatPhone } from "@/lib/format";
import { centsToInput } from "@/lib/money";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Ajustes del taller" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Ajustes del taller</h1>
      <Suspense
        fallback={
          <p role="status" className="text-slate-500">
            Cargando ajustes…
          </p>
        }
      >
        <WorkshopSettings />
      </Suspense>
    </div>
  );
}

async function WorkshopSettings() {
  const workshop = await getCurrentWorkshop();
  return (
    <SettingsForm
      initialValues={{
        name: workshop.name,
        taxId: workshop.taxId ?? "",
        hourlyRate:
          workshop.defaultHourlyRateCents === null
            ? ""
            : centsToInput(workshop.defaultHourlyRateCents),
        address: workshop.address ?? "",
        phone: workshop.phone === null ? "" : formatPhone(workshop.phone),
        email: workshop.email ?? "",
      }}
    />
  );
}
