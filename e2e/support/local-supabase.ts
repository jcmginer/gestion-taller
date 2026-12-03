import { execSync } from "node:child_process";

export type LocalSupabase = {
  url: string;
  publishableKey: string;
  secretKey: string;
};

/**
 * Lee las credenciales de la instancia local de Supabase (Docker).
 * Las pruebas nunca usan la base de datos de producción (decisión 0004).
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
  const status = JSON.parse(raw) as Record<string, string>;
  return {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
  };
}
