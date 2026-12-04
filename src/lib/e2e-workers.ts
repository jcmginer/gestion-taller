/**
 * Trabajadores de Playwright en local si no se indica otra cosa. Medido en el issue #20 con
 * analytics de Supabase desactivado en local: con 1, 2 y 4 pasan todas las ejecuciones; 2 deja
 * margen en la máquina virtual de Docker y tarda menos de un minuto. Se cambia con `E2E_WORKERS`.
 */
export const DEFAULT_LOCAL_E2E_WORKERS = 2;

/** Trabajadores en la CI: uno, para que las pruebas no compitan por la base de datos. */
export const CI_E2E_WORKERS = 1;

type E2eWorkersOptions = {
  /** Valor de la variable de entorno `E2E_WORKERS` (sin definir si no existe). */
  value: string | undefined;
  /** Si las pruebas se ejecutan en la CI (`CI` definida). */
  ci: boolean;
};

/**
 * Decide cuántos trabajadores usa Playwright en las pruebas e2e.
 *
 * - Si `E2E_WORKERS` está definida, manda ella: tiene que ser un entero mayor o igual que 1
 *   (se toleran espacios alrededor). Si no lo es, lanza un error que explica cómo corregirlo.
 * - Si no está definida: 1 en la CI y {@link DEFAULT_LOCAL_E2E_WORKERS} en local.
 *
 * La opción `--workers` de Playwright tiene prioridad sobre lo que devuelva esta función.
 */
export function resolveE2eWorkers({ value, ci }: E2eWorkersOptions): number {
  if (value === undefined) {
    return ci ? CI_E2E_WORKERS : DEFAULT_LOCAL_E2E_WORKERS;
  }
  const trimmed = value.trim();
  const workers = Number(trimmed);
  if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(workers) || workers < 1) {
    throw new Error(
      [
        `Pruebas e2e detenidas: E2E_WORKERS vale «${value}», y tiene que ser un número entero mayor o igual que 1.`,
        `Cómo corregirlo: usa, por ejemplo, E2E_WORKERS=2 npm run test:e2e, o quita la variable para usar el valor por defecto.`,
      ].join("\n"),
    );
  }
  return workers;
}
