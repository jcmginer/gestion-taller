"use client";

export type ErrorPanelProps = {
  error: unknown;
  retry: () => void;
};

/** Mensaje de error de las fronteras `error.tsx`, con opción de reintentar. */
export function ErrorPanel({ retry }: ErrorPanelProps) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-4">
      <h1 className="text-2xl font-bold">Algo ha fallado</h1>
      <p className="text-slate-600">
        No se han podido cargar los datos. Comprueba la conexión y vuelve a intentarlo.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-slate-900 px-4 font-medium text-white hover:bg-slate-700"
      >
        Reintentar
      </button>
    </div>
  );
}
