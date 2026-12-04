import { execFile } from "node:child_process";
import { join } from "node:path";
import { adminClient, deleteTestUser, randomEmail, randomPassword, type TestUser } from "./users";

/** Resultado de una ejecución de `npm run demo:seed`. */
export type DemoSeedRun = { code: number; stdout: string; stderr: string };

const SCRIPT = join(process.cwd(), "scripts", "demo-seed.ts");

/**
 * Ejecuta el script de la demo (`scripts/demo-seed.ts`, como `npm run demo:seed`) con solo las
 * variables de entorno indicadas, además de PATH, HOME y NODE_ENV: así ni las de la terminal ni
 * las de Playwright se cuelan en la prueba.
 */
export function runDemoSeed(
  env: Record<string, string>,
  args: readonly string[] = [],
): Promise<DemoSeedRun> {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", SCRIPT, ...args],
      {
        cwd: process.cwd(),
        env: {
          NODE_ENV: "test",
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          ...env,
        },
        timeout: 120_000,
      },
      (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") {
          reject(error);
          return;
        }
        resolve({ code: error ? Number(error.code) : 0, stdout, stderr });
      },
    );
  });
}

/** Credenciales del usuario de demo generadas en la propia prueba (D-08). */
export type DemoCredentials = { email: string; password: string };

export function randomDemoCredentials(): DemoCredentials {
  return { email: randomEmail(), password: randomPassword() };
}

/** Variables de entorno del script contra Supabase local (las define playwright.config.ts). */
export function localDemoEnv(credentials: DemoCredentials): Record<string, string> {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY: las define playwright.config.ts.");
  }
  return {
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: secretKey,
    DEMO_USER_EMAIL: credentials.email,
    DEMO_USER_PASSWORD: credentials.password,
  };
}

/** Usuario de demo creado por el script, o `null` si no existe. */
export async function findDemoUser(credentials: DemoCredentials): Promise<TestUser | null> {
  const admin = adminClient();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      throw new Error(`No se han podido consultar los usuarios: ${error.message}`);
    }
    const found = data.users.find((user) => user.email === credentials.email);
    if (found) {
      return { id: found.id, ...credentials };
    }
    if (data.users.length < 1000) {
      return null;
    }
  }
}

/** Borra el usuario de demo de la prueba (y, en cascada, su taller), si existe. */
export async function deleteDemoUser(credentials: DemoCredentials): Promise<void> {
  const user = await findDemoUser(credentials);
  if (user) {
    await deleteTestUser(user);
  }
}
