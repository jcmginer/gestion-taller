/**
 * `npm run build:e2e`: build de producción contra Supabase local para las e2e en
 * modo CI. Lo usan la CI y `playwright.config.ts` (decisión 0004).
 */
import { buildForE2e } from "./e2e-build.ts";

try {
  buildForE2e();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
