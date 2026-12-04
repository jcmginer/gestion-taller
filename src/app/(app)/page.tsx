import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { getCurrentWorkshop } from "@/lib/data/workshops";
import { formatEuros } from "@/lib/format";

export const metadata: Metadata = { title: "Panel" };

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Panel</h1>
      <Suspense fallback={<p className="text-slate-500">Cargando datos del taller…</p>}>
        <WorkshopSummary />
      </Suspense>
    </div>
  );
}

async function WorkshopSummary() {
  const workshop = await getCurrentWorkshop();
  return (
    <section
      aria-labelledby="workshop-heading"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <h2 id="workshop-heading" className="text-lg font-semibold">
        {workshop.name}
      </h2>
      <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">CIF</dt>
          <dd>{workshop.taxId ?? "Sin indicar"}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Precio por hora (sin IVA)</dt>
          <dd>
            {workshop.defaultHourlyRateCents === null
              ? "Sin indicar"
              : formatEuros(workshop.defaultHourlyRateCents)}
          </dd>
        </div>
      </dl>
      <ButtonLink href="/settings" variant="secondary" className="mt-3">
        Ajustes del taller
      </ButtonLink>
    </section>
  );
}
