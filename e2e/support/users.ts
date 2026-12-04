import { randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import type { Database } from "../../src/lib/supabase/types";

export type TestUser = { id: string; email: string; password: string };

function requireEnv(name: "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY" | "SUPABASE_SECRET_KEY") {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta ${name}: lo define playwright.config.ts a partir de Supabase local.`);
  }
  return value;
}

/**
 * Cliente con la clave secreta de Supabase local: se salta RLS y los permisos de columna.
 * Sirve para preparar y limpiar datos, y para comprobar que una regla la impone la propia
 * base de datos (triggers) y no solo los permisos del usuario.
 */
export function adminClient(): SupabaseClient<Database> {
  return createClient<Database>(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Las operaciones de administración (crear y borrar usuarios) se reintentan si Supabase
 * Auth local responde con un error transitorio (5xx o tiempo agotado) por estar cargado.
 * Solo afecta a la preparación y limpieza de datos, no a lo que se prueba.
 */
async function withAdminRetry<T extends { error: { status?: number; message: string } | null }>(
  operation: () => Promise<T>,
): Promise<T> {
  const attempts = 4;
  let result = await operation();
  for (let attempt = 1; attempt < attempts && isTransient(result.error); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    result = await operation();
  }
  return result;
}

function isTransient(error: { status?: number; message: string } | null): boolean {
  if (!error) {
    return false;
  }
  return (error.status ?? 0) >= 500 || error.status === 0 || /timed out/i.test(error.message);
}

/** Email de prueba único (dominio reservado `.test`). */
export function randomEmail(): string {
  return `e2e-${randomUUID()}@example.test`;
}

/** Contraseña aleatoria generada en cada ejecución. */
export function randomPassword(): string {
  return randomBytes(18).toString("base64url");
}

/**
 * Crea un usuario de prueba en Supabase local, como haría el administrador.
 * Email y contraseña se generan al vuelo: no hay credenciales en el código.
 */
export async function createTestUser(): Promise<TestUser> {
  const email = randomEmail();
  const password = randomPassword();
  const { data, error } = await withAdminRetry(() =>
    adminClient().auth.admin.createUser({ email, password, email_confirm: true }),
  );
  if (error || !data.user) {
    throw new Error(`No se ha podido crear el usuario de prueba: ${error?.message}`);
  }
  return { id: data.user.id, email, password };
}

/** Borra el usuario de prueba (y, en cascada, su taller). Si ya no existe, no hace nada. */
export async function deleteTestUser(user: TestUser): Promise<void> {
  const { error } = await withAdminRetry(() => adminClient().auth.admin.deleteUser(user.id));
  if (error && error.status !== 404) {
    throw new Error(`No se ha podido borrar el usuario de prueba: ${error.message}`);
  }
}

/** Cliente sin sesión, con la clave publicable (la misma que usa el navegador). */
export function anonymousClient(): SupabaseClient<Database> {
  return createClient<Database>(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_PUBLISHABLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** Cliente con la sesión del usuario: lo que ese usuario puede hacer según RLS. */
export async function signedInClient(user: TestUser): Promise<SupabaseClient<Database>> {
  const client = anonymousClient();
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) {
    throw new Error(`No se ha podido iniciar sesión con el usuario de prueba: ${error.message}`);
  }
  return client;
}

/** Inicia sesión desde la pantalla de login. */
export async function loginThroughUi(page: Page, user: TestUser): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contraseña").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("/");
}
