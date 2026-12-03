# Revisión 011 · chore/18-e2e-solo-supabase-local · ronda 1

**Veredicto:** RECHAZADO

## Pruebas automáticas

Revisados los cambios sin commit sobre `develop` (`acca2fc`): 7 ficheros modificados y 4 nuevos.

| Comprobación | Resultado                                                                     |
| ------------ | ----------------------------------------------------------------------------- |
| format:check | ✅                                                                            |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                |
| typecheck    | ✅                                                                            |
| test         | ✅ (88 pruebas, 6 ficheros; 13 de ellas de `isLocalUrl`)                      |
| build        | ✅ (`npm run build` normal, con `.env.local`)                                 |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 18 de BD = 57, a la primera, `next dev`)    |
| test:e2e CI  | ✅ (`CI=1`, 57 a la primera, dos veces: reutilizando el build y recompilando) |

No se ha hecho `db:reset`: la base local sigue con la migración de vehículos de la otra rama.

## Comprobaciones de seguridad (D-13), en este orden

1. **Protección con URL no local, sin tocar el repositorio.** Copia aislada del proyecto en `/tmp`, con `supabase` simulado (devuelve `API_URL` = `https://ejemplo-no-local.invalid`) y `next` simulado (solo deja constancia de que se le ha llamado):
   - `npx playwright test`, `CI=1 npx playwright test` y `E2E_BASE_URL=… npx playwright test`: salen con código 1 al cargar `playwright.config.ts:11`, con el mensaje en español que dice la URL encontrada y cómo corregirlo.
   - `npm run build:e2e`: sale con código 1 con el mismo mensaje.
   - `next` no se invocó en ningún caso y no se creó `.next`.
2. **Testigo.** Con `hasE2eBuildFor` sobre un `.next` de prueba: solo devuelve `true` con `BUILD_ID`, URL y clave coincidentes. Devuelve `false` sin `.next`, sin testigo, con testigo de otro `BUILD_ID`, de otra URL o de otra clave, con testigo corrupto y con testigo sin `BUILD_ID`.
3. **`npm run build` normal (D-03).** Compila con `.env.local` como siempre (criterio 3). `next build` limpia `.next`: el testigo desaparece y el `BUILD_ID` cambia. Con ese `.next` (que incrusta el host de producción), `hasE2eBuildFor(readLocalSupabase())` devuelve `false`, así que las e2e en modo CI no lo reutilizarían.
4. **Sustitución del build de producción.** No he podido borrar `.next` (permiso denegado). En su lugar, `npm run build:e2e`: compila contra `http://127.0.0.1:54321`, escribe el testigo con el `BUILD_ID` nuevo y deja `.next` sin ninguna referencia al host de producción (comprobado con `grep` sobre todo `.next`, incluida `cache`).
5. **Camino de la CI.** `npm run build:e2e` y después `CI=1 npm run test:e2e`: 57 pruebas pasan y no se recompila (no aparece «Compilando para las e2e»; el `BUILD_ID` no cambia). Es el mismo orden que `ci.yml`.
6. **Recompilación automática.** Con un testigo inválido escrito a mano en `.next`, `CI=1 npm run test:e2e` recompila primero (`build:e2e && start`), escribe un testigo nuevo y pasan las 57 pruebas.
7. **Estado final.** `.next` contiene un build de e2e con testigo válido y ninguna referencia al host de producción.

## URL trampa en `isLocalUrl`

Además de las 13 pruebas, he probado a mano: `http://localhost.`, `http://[::ffff:127.0.0.1]`, `http://evil.com#@localhost`, `http://evil.com\.localhost`, `http://localhost%2eevil.com`, `http://127.0.0.1%00.evil.com`, `http://LOCALHOST.evil.com`, `https://localhost:443@evil.com` y `http://localhost:99999`. Todas se rechazan.

`http://127.1` y `http://0x7f000001` se aceptan porque `URL` las normaliza a `127.0.0.1`, y son locales de verdad. `http://localhost\@evil.com` también se acepta, con `hostname` = `localhost`. Es correcto: supabase-js y el navegador usan el mismo analizador WHATWG y también irían a `localhost`.

## Criterios de aceptación

- [ ] **Antes de arrancar, las e2e comprueban que la URL de Supabase que usarán la app y las pruebas es local.** Se cumple cuando Playwright arranca la app (`next dev` o `next start`), pero no con `E2E_BASE_URL`: ver fallo 1.
- [x] **En modo CI en local no se compila contra producción y no se reutiliza un build ajeno.** Comprobado en los puntos 2 a 6.
- [x] **`npm run build` y Vercel siguen igual.** El script `build` no cambia. El paso `npm run build` del trabajo `calidad` de `ci.yml` tampoco. `allowImportingTsExtensions` no afecta a `next build`, que pasa sin cambios.
- [x] **La CI sigue en verde.** Todas las comprobaciones de la CI pasan en local, incluido el orden `build:e2e` → `test:e2e` del trabajo `e2e`. La CI real la verá el Orquestador en el PR.
- [x] **Pruebas unitarias de `isLocalUrl` con casos límite.** `src/lib/local-url.test.ts` cubre todos los casos pedidos y algunos más: vacía, `localhost`, `127.0.0.1`, puertos, `https`, `localhost.example.com`, usuario@host e IPv6.
- [x] **La documentación explica las e2e en modo CI en local.** `docs/decisiones/0004-…md` (sección «Cómo ejecutar las e2e») y `README.md`.

## Directrices

- **D-01 a D-04.** Ejecutadas completas; todas pasan (tabla de arriba).
- **D-05.** `isLocalUrl` (función nueva de `src/lib/`) tiene pruebas con casos límite.
- **D-06, D-07, D-09 a D-12, D-14, D-15 y D-20 a D-33** (salvo D-24 y D-25). No aplican: no hay flujos, tablas, interfaz ni código de la aplicación nuevos.
- **D-08.** Sin secretos. El testigo guarda la clave publicable local de demostración (pública por diseño), y solo dentro de `.next`, que está ignorado.
- **D-13.** Ver fallo 1.
- **D-16.** Sin `any`, `@ts-ignore`, `console.log` ni código comentado. Los mensajes van por `process.stderr.write`.
- **D-17 y D-19.** Sin duplicados. Nombres en inglés y mensajes en español correcto.
- **D-24.** Ver fallo 1. Nada fuera de alcance: no se tocan pruebas existentes ni la aplicación.
- **D-25.** Sin entrada en `CHANGELOG.md`, y es correcto: no cambia nada visible para el usuario. Los commits los hará el Orquestador.

## Fallos

1. **D-13 / D-24 (criterio 1)** · `playwright.config.ts:7` y `playwright.config.ts:62` · Con `E2E_BASE_URL`, Playwright no arranca la app y nadie comprueba con qué Supabase habla. La comprobación de `readLocalSupabase` solo cubre la URL que usan las pruebas, no la de la app. El criterio pide comprobar las dos («la app y las pruebas»).

   El hueco reproduce el incidente del issue. El README indica `cp .env.example .env.local` y `npm run dev`, así que cualquier servidor de desarrollo abierto en la máquina habla con producción. Bastaría con `E2E_BASE_URL=http://localhost:3000 npm run test:e2e` para que las pruebas creen usuarios en local y la app envíe sus inicios de sesión a producción.

   Es justo lo que el puerto propio 3100 quería evitar (decisión 0004, línea 15). Además, la decisión 0004 (línea 16) afirma que se detiene «antes de arrancar nada», y en este modo no es cierto.

   `E2E_BASE_URL` no se usa en la CI, ni en la documentación, ni en ningún script. **Se espera** una de estas dos cosas:
   - eliminar ese modo, de forma que las e2e siempre arranquen su propio servidor con las variables locales;
   - o que las e2e se detengan, con un mensaje en español, cuando no puedan garantizar que la app usa Supabase local.

   Si se mantiene el modo con alguna garantía, tiene que quedar documentado en la decisión 0004 y probado como el resto.

## Observaciones (no bloquean)

- **Decisión 0004, estructura.** La nueva sección «## Cómo ejecutar las e2e» se ha insertado en mitad de la lista de «Decisión». La viñeta «Las migraciones se aplican a producción a mano…» (línea 30) ha quedado debajo de esa sección, separada de las demás decisiones. Conviene devolverla a «Decisión» y poner la sección nueva después.
- **Versión de Node.** `build:e2e` ejecuta `.ts` con Node a pelo, sin flags. Funciona en Node 24 (`.nvmrc`, CI) y en Node 26 (local), que quitan los tipos por defecto. Pero `engines` dice `>=22`, y entre Node 22.0 y 22.17 `node fichero.ts` falla con `ERR_UNKNOWN_FILE_EXTENSION`. Ese fallo es seguro (no compila nada), pero conviene subir `engines` a `>=22.18` o documentarlo. Entre Node 22.18 y 23.x saldrá además un `ExperimentalWarning` inofensivo.
- **`allowImportingTsExtensions`.** Es válido porque el `tsconfig.json` ya tiene `noEmit: true`. `typecheck`, `lint` y `next build` pasan. La carga de `playwright.config.ts`, que importa `e2e-build.ts`, que a su vez importa con extensión `.ts`, funciona con el cargador de Playwright.
- **`hasE2eBuildFor` y `buildForE2e` no tienen pruebas automáticas.** Viven en `e2e/support/`, no en `src/lib/`, así que D-05 no los exige, y aquí se han comprobado a mano. Pero son la segunda barrera del issue. Sacar la comparación del testigo a una función pura con pruebas unitarias evitaría que una regresión pase sin ser vista.
- **`DIST_DIR` usa `process.cwd()`.** Si se lanzara Playwright desde otro directorio, buscaría `.next` en el sitio equivocado. Fallaría hacia el lado seguro (no hay testigo, así que recompila en el directorio del config), pero `path.dirname` del propio fichero sería más robusto.
- **`isLocalUrl` acepta `http://localhost\@evil.com`.** El `hostname` resultante es `localhost`, igual que para supabase-js y el navegador, así que no es un hueco. Podría añadirse como caso documentado en las pruebas.
