"use client";

import type { ReactNode } from "react";
import { buttonClasses } from "./button-link";

/** Botón que abre el diálogo de impresión del navegador (desde ahí también se guarda en PDF). */
export function PrintButton({ children }: { children: ReactNode }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClasses("primary")}>
      {children}
    </button>
  );
}
