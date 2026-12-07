import { defineConfig, devices } from "@playwright/test";
import { hasE2eBuildFor } from "./e2e/support/e2e-build";
import { readLocalSupabase } from "./e2e/support/local-supabase";
import { resolveE2eWorkers } from "./src/lib/e2e-workers.ts";

// Las e2e arrancan siempre su propio servidor de la app: es la única forma de garantizar
// que la app usa Supabase local. Lanzarlas contra un servidor ya abierto (que podría
// estar conectado a producción) no está permitido.
if (process.env.E2E_BASE_URL) {
  throw new Error(
    [
      `Pruebas e2e detenidas: E2E_BASE_URL está definida («${process.env.E2E_BASE_URL}»), pero ese modo ya no existe.`,
      "Las e2e no pueden comprobar con qué Supabase habla un servidor que no arrancan ellas, y podría ser producción (decisión 0004).",
      "Cómo corregirlo: quita E2E_BASE_URL del entorno; las e2e arrancan su propio servidor contra Supabase local.",
    ].join("\n"),
  );
}

// Puerto propio para no chocar con un `npm run dev` abierto contra producción.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

// Las pruebas e2e apuntan siempre a Supabase local (decisión 0004). Si la URL no es
// local, `readLocalSupabase` lanza un error y no arranca ningún servidor ni prueba.
const supabase = readLocalSupabase();
process.env.SUPABASE_URL = supabase.url;
process.env.SUPABASE_PUBLISHABLE_KEY = supabase.publishableKey;
process.env.SUPABASE_SECRET_KEY = supabase.secretKey;

/**
 * Comando del servidor de la app.
 * - En local: `next dev`, que compila al vuelo con las variables de `env` (Supabase local).
 * - En modo CI: `next start` sirve un build ya hecho, con NEXT_PUBLIC_SUPABASE_URL incrustada.
 *   Solo se reutiliza si lo hizo `npm run build:e2e` contra esta Supabase local; si no
 *   (p. ej. un `npm run build` con `.env.local`, que apunta a producción), se recompila antes.
 */
function webServerCommand(): { command: string; timeout: number } {
  if (!process.env.CI) {
    return { command: `npm run dev -- -p ${PORT}`, timeout: 120_000 };
  }
  if (hasE2eBuildFor(supabase)) {
    return { command: `npm run start -- -p ${PORT}`, timeout: 120_000 };
  }
  return { command: `npm run build:e2e && npm run start -- -p ${PORT}`, timeout: 600_000 };
}

// Pruebas de aislamiento de datos (D-07): hablan directamente con la base de datos, sin navegador.
const DATABASE_TESTS = /.*\.db\.spec\.ts/;

/**
 * Cada prueba e2e se ejecuta en escritorio y en móvil (Android e iPhone):
 * la app se usa en el mostrador y desde el móvil en el foso.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Cada prueba crea, autentica y borra usuarios en Supabase local (Docker). Por defecto,
  // 1 trabajador en la CI y 2 en local (medido en el issue #20). Se cambia con E2E_WORKERS
  // o con --workers.
  workers: resolveE2eWorkers({ value: process.env.E2E_WORKERS, ci: !!process.env.CI }),
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  },
  projects: [
    { name: "escritorio", testIgnore: DATABASE_TESTS, use: { ...devices["Desktop Chrome"] } },
    { name: "android", testIgnore: DATABASE_TESTS, use: { ...devices["Pixel 7"] } },
    { name: "iphone", testIgnore: DATABASE_TESTS, use: { ...devices["iPhone 15"] } },
    { name: "aislamiento", testMatch: DATABASE_TESTS },
  ],
  webServer: {
    ...webServerCommand(),
    url: baseURL,
    // Nunca se reutiliza un servidor ya abierto: podría estar conectado a producción.
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: supabase.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
    },
  },
});
