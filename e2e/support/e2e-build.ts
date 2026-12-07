import { execSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readLocalSupabase, type LocalSupabase } from "./local-supabase.ts";

/**
 * Build de producción para las e2e en modo CI (`next start`).
 *
 * `next build` incrusta NEXT_PUBLIC_SUPABASE_URL en el código, así que un `.next`
 * compilado con las variables de `.env.local` hablaría con Supabase de producción
 * aunque `next start` reciba las variables locales. Por eso las e2e solo reutilizan
 * un build hecho por `buildForE2e()`, que compila contra Supabase local y deja un
 * fichero testigo con el BUILD_ID de ese build y la URL usada. Cualquier otro build
 * (`npm run build`, Vercel...) genera un BUILD_ID nuevo y no tiene testigo válido.
 */

const DIST_DIR = join(process.cwd(), ".next");
const BUILD_ID_FILE = join(DIST_DIR, "BUILD_ID");
const WITNESS_FILE = join(DIST_DIR, "e2e-supabase.json");

type E2eBuildWitness = {
  buildId: string;
  supabaseUrl: string;
  publishableKey: string;
};

function readBuildId(): string | null {
  if (!existsSync(BUILD_ID_FILE)) {
    return null;
  }
  return readFileSync(BUILD_ID_FILE, "utf8").trim() || null;
}

function readWitness(): E2eBuildWitness | null {
  if (!existsSync(WITNESS_FILE)) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(WITNESS_FILE, "utf8"));
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "buildId" in parsed &&
      "supabaseUrl" in parsed &&
      "publishableKey" in parsed &&
      typeof parsed.buildId === "string" &&
      typeof parsed.supabaseUrl === "string" &&
      typeof parsed.publishableKey === "string"
    ) {
      return {
        buildId: parsed.buildId,
        supabaseUrl: parsed.supabaseUrl,
        publishableKey: parsed.publishableKey,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Indica si el `.next` actual lo compiló `buildForE2e()` contra esta misma
 * Supabase local. Si no hay testigo, o es de otro build u otra URL, no se reutiliza.
 */
export function hasE2eBuildFor(supabase: LocalSupabase): boolean {
  const buildId = readBuildId();
  const witness = readWitness();
  return (
    buildId !== null &&
    witness !== null &&
    witness.buildId === buildId &&
    witness.supabaseUrl === supabase.url &&
    witness.publishableKey === supabase.publishableKey
  );
}

/**
 * Compila la app contra Supabase local y deja el testigo. Si la URL de Supabase
 * no es local, se detiene antes de compilar (lo comprueba `readLocalSupabase`).
 */
export function buildForE2e(): void {
  const supabase = readLocalSupabase();
  rmSync(WITNESS_FILE, { force: true });
  process.stderr.write(`Compilando para las e2e contra Supabase local (${supabase.url})...\n`);
  execSync("npx next build", {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: supabase.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
    },
  });
  const buildId = readBuildId();
  if (buildId === null) {
    throw new Error("El build de las e2e no ha generado .next/BUILD_ID.");
  }
  const witness: E2eBuildWitness = {
    buildId,
    supabaseUrl: supabase.url,
    publishableKey: supabase.publishableKey,
  };
  writeFileSync(WITNESS_FILE, `${JSON.stringify(witness, null, 2)}\n`);
}
