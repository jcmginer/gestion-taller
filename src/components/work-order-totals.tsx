import type { ReactNode } from "react";
import { formatEuros } from "@/lib/format";
import { VAT_RATE_PERCENT, type WorkOrderTotals } from "@/lib/work-orders";

type WorkOrderTotalsSummaryProps = {
  totals: WorkOrderTotals;
  /** Texto adicional bajo los totales (p. ej. la validez del presupuesto). */
  footer?: ReactNode;
};

/** Base imponible, IVA y total de una orden (D-27), en la ficha y en el documento impreso. */
export function WorkOrderTotalsSummary({ totals, footer }: WorkOrderTotalsSummaryProps) {
  return (
    <section
      aria-labelledby="work-order-totals-heading"
      className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4"
    >
      <h2 id="work-order-totals-heading" className="text-lg font-semibold">
        Totales
      </h2>
      <p className="text-sm text-slate-500">Los precios de las líneas no incluyen IVA.</p>
      <dl className="mt-2 flex flex-col gap-1">
        <TotalRow label="Base imponible" cents={totals.baseCents} />
        <TotalRow label={`IVA (${VAT_RATE_PERCENT} %)`} cents={totals.vatCents} />
        <TotalRow label="Total" cents={totals.totalCents} strong />
      </dl>
      {footer}
    </section>
  );
}

function TotalRow({
  label,
  cents,
  strong = false,
}: {
  label: string;
  cents: number;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 ${strong ? "border-t border-slate-200 pt-2 text-lg font-bold" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{formatEuros(cents)}</dd>
    </div>
  );
}
