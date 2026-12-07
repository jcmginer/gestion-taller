import { execSync } from "node:child_process";
import { isLocalUrl } from "../../src/lib/local-url.ts";

export type LocalSupabase = {
  url: string;
  publishableKey: string;
  secretKey: string;
};

/**
 * Lee las credenciales de la instancia local de Supabase (Docker).
 * Las pruebas nunca usan la base de datos de producción (decisión 0004): si la URL
 * no es local, se detiene con un error antes de arrancar ningún servidor ni prueba.
 * Las claves locales son las de demostración que trae la CLI: no son secretas.
 */
export function readLocalSupabase(): LocalSupabase {
  let raw: string;
  try {
    raw = execSync("npx supabase status -o json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Supabase local no está en marcha. Arráncalo con `npm run db:start`.");
  }
  const status = JSON.parse(raw) as Record<string, string | undefined>;
  const url = status.API_URL ?? "";
  assertLocalSupabaseUrl(url);
  return {
    url,
    publishableKey: status.PUBLISHABLE_KEY ?? "",
    secretKey: status.SECRET_KEY ?? "",
  };
}

/** Detiene las pruebas si la URL de Supabase no es local (localhost, 127.0.0.1 o ::1). */
export function assertLocalSupabaseUrl(url: string): void {
  if (isLocalUrl(url)) {
    return;
  }
  throw new Error(
    [
      `Pruebas e2e detenidas: la URL de Supabase es «${url || "(vacía)"}» y no es local.`,
      "Las pruebas solo pueden usar Supabase local (localhost, 127.0.0.1 o ::1) para no tocar producción (decisión 0004).",
      "Cómo corregirlo: arranca Supabase local con `npm run db:start` y comprueba que `npx supabase status` muestra una API_URL local, como http://127.0.0.1:54321.",
    ].join("\n"),
  );
}
