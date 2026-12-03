import { defineConfig, devices } from "@playwright/test";
import { readLocalSupabase } from "./e2e/support/local-supabase";

// Puerto propio para no chocar con un `npm run dev` abierto contra producción.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

// Las pruebas e2e apuntan siempre a Supabase local (decisión 0004).
const supabase = readLocalSupabase();
process.env.SUPABASE_URL = supabase.url;
process.env.SUPABASE_SECRET_KEY = supabase.secretKey;

/**
 * Cada prueba e2e se ejecuta en escritorio y en móvil (Android e iPhone):
 * la app se usa en el mostrador y desde el móvil en el foso.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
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
