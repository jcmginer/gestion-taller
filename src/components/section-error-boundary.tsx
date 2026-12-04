"use client";

import { catchError, type ErrorInfo } from "next/error";
import { buttonClasses } from "./button-link";

type SectionErrorProps = {
  /** Qué no se ha podido cargar, en una frase: «No se han podido cargar los coches en taller.» */
  message: string;
};

function SectionError({ message }: SectionErrorProps, { retry }: ErrorInfo) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900"
    >
      <p>{message} Comprueba la conexión y vuelve a intentarlo.</p>
      <button type="button" onClick={() => retry()} className={buttonClasses("secondary")}>
        Reintentar
      </button>
    </div>
  );
}

/**
 * Frontera de error de una sección de la página: si falla la carga de sus datos, muestra
 * `message` con la opción de reintentar, y el resto de la página sigue funcionando.
 */
export const SectionErrorBoundary = catchError(SectionError);
