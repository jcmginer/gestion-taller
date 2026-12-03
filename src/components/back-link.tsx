import Link from "next/link";
import type { ReactNode } from "react";

type BackLinkProps = { href: string; children: ReactNode };

/** Enlace para volver a la pantalla anterior, con área táctil de 44 px de alto. */
export function BackLink({ href, children }: BackLinkProps) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 min-w-11 items-center self-start text-sm font-medium text-slate-600 hover:text-slate-900"
    >
      <span aria-hidden="true" className="mr-1">
        ←
      </span>
      {children}
    </Link>
  );
}
