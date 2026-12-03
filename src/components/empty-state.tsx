import type { ReactNode } from "react";

type EmptyStateProps = { children: ReactNode };

/** Aviso de lista vacía, con espacio para una acción (p. ej. «Nuevo cliente»). */
export function EmptyState({ children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-slate-600">
      {children}
    </div>
  );
}
