import Link from "next/link";
import type { ReactNode } from "react";
import { formatEuros } from "@/lib/format";
import type { WorkOrderStatus } from "@/lib/work-orders";
import { WorkOrderStatusBadge } from "./work-order-status-badge";

type WorkOrderCardProps = {
  id: string;
  /** Número para mostrar: «OR-2026-0001». */
  code: string;
  /** Estado; si se omite (p. ej. en una lista de un solo estado), no se muestra. */
  status?: WorkOrderStatus;
  /** Total con IVA en céntimos; si se omite, no se muestra. */
  totalCents?: number;
  /** Datos propios de cada lista (matrícula y cliente, fecha y kilómetros...). */
  children: ReactNode;
};

/** Orden en una tarjeta que lleva a su ficha: número, estado, los datos de cada lista y el total. */
export function WorkOrderCard({ id, code, status, totalCents, children }: WorkOrderCardProps) {
  return (
    <Link
      href={`/work-orders/${id}`}
      className="flex min-h-11 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono font-semibold">{code}</span>
        {status === undefined ? null : <WorkOrderStatusBadge status={status} />}
      </span>
      {children}
      {totalCents === undefined ? null : (
        <span className="font-semibold">Total: {formatEuros(totalCents)}</span>
      )}
    </Link>
  );
}
