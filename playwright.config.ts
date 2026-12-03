import { defineConfig, devices } from "@playwright/test";
import { readLocalSupabase } from "./e2e/support/local-supabase";

// Puerto propio para no chocar con un `npm run dev` abierto contra producción.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

// Las pruebas e2e apuntan siempre a Supabase local (decisión 0004).
const supabase = readLocalSupabase();
process.env.SUPABASE_URL = supabase.url;
process.env.SUPABASE_PUBLISHABLE_KEY = supabase.publishableKey;
process.env.SUPABASE_SECRET_KEY = supabase.secretKey;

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
  // En local, como mucho 4 a la vez: cada prueba crea, autentica y borra usuarios, y
  // Supabase Auth (bcrypt) se satura con tantos trabajadores como núcleos.
  workers: process.env.CI ? 1 : 4,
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
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          NEXT_PUBLIC_SUPABASE_URL: supabase.url,
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
        },
      },
});
