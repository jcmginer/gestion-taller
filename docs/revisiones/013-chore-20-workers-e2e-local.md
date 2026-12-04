# Revisión 013 · chore/20-workers-e2e-local · ronda 1

**Veredicto:** APROBADO

## Pruebas automáticas

Revisados los cambios sin commit sobre `develop` (`db94304`): 4 ficheros modificados (`README.md`, decisión 0004, `playwright.config.ts`, `supabase/config.jsonc`) y 2 nuevos (`src/lib/e2e-workers.ts` y su prueba). No he reiniciado ni reseteado Supabase local.

| Comprobación | Resultado                                                                         |
| ------------ | --------------------------------------------------------------------------------- |
| format:check | ✅                                                                                |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                    |
| typecheck    | ✅                                                                                |
| test         | ✅ (142 pruebas, 10 ficheros; 11 de ellas de `resolveE2eWorkers`)                 |
| build        | ✅ (`npm run build` normal, con `.env.local`)                                     |
| test:e2e     | ✅ (18 pruebas × 3 dispositivos + 28 de aislamiento = 82, tres veces, `next dev`) |

## Medición (criterio 4)

Tres ejecuciones completas seguidas de `npm run test:e2e`, valor por defecto, sin `CI`:

| Ejecución | Trabajadores | Resultado | Tiempo Playwright | Tiempo total |
| --------- | ------------ | --------- | ----------------- | ------------ |
| 1         | 2            | 82 pasan  | 55,0 s            | 56 s         |
| 2         | 2            | 82 pasan  | 54,4 s            | 55 s         |
| 3         | 2            | 82 pasan  | 56,1 s            | 57 s         |

Ningún fallo ni reintento. Coincide con lo que mide Develop (unos 57 s con 2 trabajadores). Tras cada ejecución, `docker stats` muestra los contenedores en reposo (CPU por debajo del 8 %) y la máquina virtual con 1,913 GiB.

## Analytics desactivado

- **Clave correcta.** El cambio está en `supabase/config.jsonc:470-475`, el bloque `analytics` de la raíz (puerto 54327, backend `postgres`), y no en `storage.analytics` (línea 160), que es otra cosa (buckets Iceberg) y ya estaba en `false`.
- **Efecto comprobado.** `npx supabase status` (CLI 3.5.0) lista como detenidos `supabase_analytics_gestion-taller` y `supabase_vector_gestion-taller` (además de `imgproxy` y `pooler`, que ya estaban desactivados). `docker ps` no muestra ningún contenedor de analytics, vector ni logflare, antes ni después de las e2e.
- **CI.** `.github/workflows/ci.yml:74` arranca con `--exclude studio,imgproxy,vector,logflare,edge-runtime,realtime,storage-api`. Excluir servicios que la configuración ya desactiva es inocuo; la CI no cambia. El trabajo `calidad` no depende de Supabase.
- **Proyecto.** Nada del código consulta registros ni usa Edge Functions; la base de datos, Auth y la API siguen funcionando (las 82 e2e lo demuestran).

## Criterios de aceptación

- [x] **Valor por defecto elegido midiendo.** 2 en local (`src/lib/e2e-workers.ts:6`), con cifras de 1, 2 y 4 trabajadores, con y sin analytics, en la decisión 0004. Las cifras deben ir también en el PR (tarea del Orquestador).
- [x] **Se cambia sin tocar el código.** `E2E_WORKERS` (comprobado: `E2E_WORKERS=abc` detiene la carga de la configuración con el mensaje en español; `E2E_WORKERS=3` lista las 82 pruebas) o `--workers`, que Playwright aplica por encima de la configuración. Documentado en la decisión 0004 y en el `README.md`.
- [x] **La CI sigue con 1 trabajador.** `resolveE2eWorkers` devuelve `CI_E2E_WORKERS` = 1 con `CI` definida y sin variable (`playwright.config.ts:62`), con prueba. La CI real la verá el Orquestador en el PR.
- [x] **5 ejecuciones seguidas en verde, con la carga anotada.** Develop las documenta (unos 58 s cada una, más de 500 MB libres y carga por debajo de 1). He reproducido 3 seguidas, todas en verde.
- [x] **Causa documentada.** La decisión 0004 explica que el origen era Logflare reiniciándose sin memoria y no el número de trabajadores.
- [x] **Ampliación de alcance (comentario del responsable).** Analytics desactivado en `supabase/config.*`; `npm run db:start` no lo arranca; medición repetida y valor por defecto elegido de nuevo.

## Directrices

- **D-01 a D-04.** Ejecutadas completas; todas pasan (tablas de arriba).
- **D-05.** `resolveE2eWorkers` tiene pruebas de los casos límite: sin variable (local y CI), cero, cadena vacía y solo espacios, negativos, decimales (`1.5`, `2.0`), porcentaje, texto, notación científica, hexadecimal, signo `+`, `Infinity`, números fuera de entero seguro, espacios y ceros a la izquierda, y que el error explica cómo corregirlo.
- **D-06, D-07, D-09 a D-12, D-14, D-15 y D-20 a D-23, D-26 a D-33.** No aplican: no hay flujos, tablas, interfaz ni código de la aplicación nuevos.
- **D-08.** Sin secretos.
- **D-13.** Sin migraciones. Las e2e solo han usado Supabase local; no se ha usado `CI=1`.
- **D-16.** Sin `any`, `@ts-ignore`, `console.log` ni código comentado (los comentarios de `config.jsonc` son explicaciones, no código).
- **D-17 y D-19.** Sin duplicados. Nombres en inglés y mensajes en español correcto.
- **D-24.** Se cumplen todos los criterios. Tocar la configuración de Supabase estaba fuera de alcance en el issue original, pero lo autoriza el comentario del responsable. No se cambian pruebas existentes.
- **D-25.** Sin entrada en `CHANGELOG.md`, y es correcto: no cambia nada visible para el usuario. Los commits los hará el Orquestador.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **`E2E_WORKERS=` vacía detiene las e2e.** Es coherente con la prueba («rechaza la cadena vacía») y el mensaje lo explica, pero alguien que deje la variable exportada vacía tendrá que quitarla. Es una decisión razonable.
- **`CI=false` cuenta como CI.** `!!process.env.CI` trata cualquier valor no vacío como CI, igual que el resto de `playwright.config.ts` (`forbidOnly`, `retries`, `reporter`). Es coherente con lo existente.
- **Prioridad de `--workers`.** No la he ejecutado (lanzaría la suite entera); es el comportamiento documentado de Playwright, que aplica las opciones de la línea de órdenes por encima de la configuración.
- **Studio sin registros en local.** Está documentado en el `README.md` y en «Consecuencias» de la decisión 0004, con cómo reactivarlo temporalmente.
