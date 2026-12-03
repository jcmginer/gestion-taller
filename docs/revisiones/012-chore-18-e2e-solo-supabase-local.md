# Revisión 012 · chore/18-e2e-solo-supabase-local · ronda 2

**Veredicto:** APROBADO

## Pruebas automáticas

Revisados los cambios sin commit sobre `develop` (`acca2fc`): 8 ficheros modificados y 5 nuevos (uno de ellos, el informe 011).

| Comprobación | Resultado                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| format:check | ✅                                                                                                          |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                                              |
| typecheck    | ✅                                                                                                          |
| test         | ✅ (88 pruebas, 6 ficheros; 13 de ellas de `isLocalUrl`)                                                    |
| build        | ✅ (`npm run build` normal, con `.env.local`)                                                               |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 18 de BD = 57, dos veces, `next dev`)                                     |
| test:e2e CI  | ✅ (`CI=1`, 57: la primera recompilando con 1 inestable que pasó al reintento; la segunda, 57 a la primera) |

## Comprobaciones de seguridad (D-13), en este orden

1. **Protección con URL no local y con `E2E_BASE_URL`, sin tocar el repositorio.** Copia aislada en `$TMPDIR` (sin `.env.local`), con `supabase` simulado (devuelve `API_URL` = `https://ejemplo-no-local.invalid`, o `http://127.0.0.1:54321` cuando se le pide) y `next` simulado (solo deja constancia de que se le ha llamado):
   - `npx playwright test` y `CI=1 npx playwright test` con URL no local: salen con código 1 en `assertLocalSupabaseUrl`, con el mensaje en español que dice la URL encontrada y cómo corregirlo.
   - `npm run build:e2e` con URL no local: sale con código 1 con el mismo mensaje.
   - `E2E_BASE_URL=http://localhost:3000 npx playwright test` (con Supabase simulado local), lo mismo con `CI=1` y `E2E_BASE_URL=… npm run test:e2e`: salen con código 1 al cargar `playwright.config.ts:9`, con el mensaje «ese modo ya no existe» y cómo corregirlo. Ni siquiera se llega a consultar `supabase status`, porque la comprobación va antes.
   - `next` no se invocó en ningún caso y no se crearon `.next`, `test-results` ni `playwright-report`. La copia se ha borrado al terminar.
2. **`npm run build` normal (D-03, criterio 3).** Compila con `.env.local` como siempre. `next build` limpia `.next`: el testigo desaparece y el `.next` contiene el host de producción (2 ficheros).
3. **Modo CI sobre ese build.** `CI=1 npm run test:e2e` detecta que el `.next` no es de e2e, recompila («Compilando para las e2e…», `BUILD_ID` nuevo, testigo con `http://127.0.0.1:54321`) y pasan las 57 pruebas. Después, `.next` sin ninguna referencia al host de producción.
4. **Reutilización.** Un segundo `CI=1 npm run test:e2e` no recompila (mismo `BUILD_ID`) y pasan las 57 a la primera.
5. **Estado final.** `.next` es un build de e2e con testigo válido y sin ninguna referencia al host de producción (comprobado con `grep` sobre todo `.next`, incluidas `cache` y `dev`).

## Rango de Node en `engines`

`^22.18.0 || >=23.6.0` es correcto. Lo he comprobado con la documentación oficial de Node (repositorio `nodejs/node`), sin instalar otras versiones:

- `doc/api/cli.md` (rama `v22.x`), entrada `--no-experimental-strip-types`: «version: v22.18.0 … Type stripping is enabled by default» (PR 56350).
- `doc/api/cli.md` (rama `main`), entrada `--no-strip-types`: el mismo cambio figura en `v23.6.0` y `v22.18.0`.
- `doc/changelogs/CHANGELOG_V23.md`: la versión 23.6.0 (2025-01-07) incluye «Unflagging --experimental-strip-types».
- `--disable-warning`, que usa el script `build:e2e`, existe desde v21.3.0 / v20.11.0, así que está disponible en todo el rango.
- `doc/api/typescript.md` (v22.x) exige extensiones en los `import` (`./file.ts`) y menciona `allowImportingTsExtensions`, que es lo que hace la rama. Los ficheros que ejecuta Node (`build-for-e2e.ts`, `e2e-build.ts`, `local-supabase.ts`, `local-url.ts`) solo usan sintaxis que se puede borrar (anotaciones e `import { type … }`), sin `enum` ni `namespace`.

Con Node 24 (`.nvmrc`, CI) y Node 26 (local) funciona. `package-lock.json` solo cambia esa línea.

## Criterios de aceptación

- [x] **Antes de arrancar, las e2e comprueban que la URL de Supabase que usarán la app y las pruebas es local.** Ahora la app siempre la arranca Playwright (`webServer` siempre presente, `reuseExistingServer: false`, `baseURL` fijo en `http://localhost:${PORT}`) con las variables de `readLocalSupabase`, que ya se han comprobado. El modo `E2E_BASE_URL` se detiene al cargar la configuración (punto 1).
- [x] **En modo CI en local no se compila contra producción y no se reutiliza un build ajeno.** Puntos 2 a 4.
- [x] **`npm run build` y Vercel siguen igual.** El script `build` no cambia, ni el paso `npm run build` del trabajo `calidad` de `ci.yml` (punto 2).
- [x] **La CI sigue en verde.** Todas las comprobaciones pasan en local, en el orden de `ci.yml` (`build:e2e` y después `test:e2e`, cubierto por los puntos 3 y 4). La CI real la verá el Orquestador en el PR.
- [x] **Pruebas unitarias de `isLocalUrl` con casos límite.** `src/lib/local-url.test.ts` cubre vacía, `localhost`, `127.0.0.1`, puertos, `https`, `localhost.example.com`, usuario@host e IPv6.
- [x] **La documentación explica las e2e en modo CI en local.** Decisión 0004 (sección «Cómo ejecutar las e2e») y `README.md`.

## Fallo de la ronda 1

1. **D-13 / D-24 · `E2E_BASE_URL`.** Corregido. `playwright.config.ts:8-16` lanza un error en español si la variable está definida, antes de leer Supabase o arrancar nada. `playwright.config.ts:20` fija `baseURL`, y `playwright.config.ts:75-84` define siempre `webServer` sin reutilizar servidores. No queda ninguna otra referencia a `E2E_BASE_URL` en el código, la CI ni los scripts. La decisión 0004 (línea 15) lo documenta.

## Directrices

- **D-01 a D-04.** Ejecutadas completas; todas pasan (tabla de arriba).
- **D-05.** `isLocalUrl` (función nueva de `src/lib/`) tiene pruebas con casos límite.
- **D-06, D-07, D-09 a D-12, D-14, D-15 y D-20 a D-33** (salvo D-24 y D-25). No aplican: no hay flujos, tablas, interfaz ni código de la aplicación nuevos.
- **D-08.** Sin secretos. El testigo guarda la clave publicable local de demostración, y solo dentro de `.next`, que está ignorado.
- **D-13.** Cumple (comprobaciones de seguridad de arriba).
- **D-16.** Sin `any`, `@ts-ignore`, `console.log` ni código comentado.
- **D-17 y D-19.** Sin duplicados. Nombres en inglés y mensajes en español correcto.
- **D-24.** Se cumplen todos los criterios. Nada fuera de alcance: no se tocan pruebas existentes ni la aplicación.
- **D-25.** Sin entrada en `CHANGELOG.md`, y es correcto: no cambia nada visible para el usuario. Los commits los hará el Orquestador.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Decisión 0004, estructura.** Corregida: la viñeta de `db:push` vuelve a «Decisión» (línea 19) y «Cómo ejecutar las e2e» va antes de «Consecuencias».
- **Prueba inestable (#20).** En la primera ejecución en modo CI, `[android] edita un cliente desde su ficha` agotó los 5 s de `toHaveURL` (`e2e/customers.spec.ts:106`) y pasó al reintento. No se reprodujo en las otras tres ejecuciones completas (2 en modo normal, 1 en modo CI). Es el mismo patrón de tiempo con la máquina cargada del issue #20, y coincidió con la recompilación.
- **`E2E_BASE_URL` vacía.** `E2E_BASE_URL=` (cadena vacía) no detiene las e2e. Es inocuo: la variable ya no se usa en ningún sitio.
- **Pendientes de la ronda 1, siguen sin cambios.** `hasE2eBuildFor` y `buildForE2e` no tienen pruebas automáticas. D-05 no las exige porque viven en `e2e/support/`, pero son la segunda barrera del issue. `DIST_DIR` usa `process.cwd()`; si falla, lo hace hacia el lado seguro (recompila). `isLocalUrl` acepta `http://localhost\@evil.com`, igual que supabase-js y el navegador, así que no es un hueco.
