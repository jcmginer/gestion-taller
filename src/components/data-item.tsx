import type { ReactNode } from "react";

type DataItemProps = { label: string; children: ReactNode };

/** Par etiqueta-valor de una ficha (dentro de un `<dl>`). */
export function DataItem({ label, children }: DataItemProps) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
