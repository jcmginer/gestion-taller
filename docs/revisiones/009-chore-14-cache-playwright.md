# Revisión 009 · chore/14-cache-playwright · ronda 1

**Veredicto:** APROBADO

## Pruebas automáticas

Revisado el cambio sin commit sobre `develop` (`18a3c1b`). El único fichero modificado es `.github/workflows/ci.yml`.

| Comprobación | Resultado                                                      |
| ------------ | -------------------------------------------------------------- |
| format:check | ✅                                                             |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                 |
| typecheck    | ✅                                                             |
| test         | ✅ (75 pruebas, 5 ficheros)                                    |
| build        | ✅                                                             |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 17 de BD = 56, a la primera) |

Las e2e se ejecutaron solo con `npm run test:e2e`, sin modo CI, como pidió el Orquestador (D-13).

## Comprobaciones del workflow

- **YAML válido.** Lo he analizado con un parser de YAML (Ruby). Los cuatro pasos nuevos quedan como se espera:
  - el `run` de «Versión de Playwright» es una sola cadena, y las comillas anidadas dentro de `$(...)` son correctas en bash;
  - los dos `if` son `steps.playwright-cache.outputs.cache-hit != 'true'` y `== 'true'`;
  - los dos pasos de instalación tienen `timeout-minutes: 8` como número.
- **El comando de versión funciona.** Ejecutado en local con un `GITHUB_OUTPUT` temporal, escribe `version=1.65.2`.
  - Coincide con `package.json`, que fija `"@playwright/test": "1.65.2"` sin rango.
  - Coincide con `node_modules/playwright` del lock, que es el que determina las versiones de los navegadores.
- **La clave cambia al actualizar Playwright.** La clave es `playwright-<os>-<arch>-<versión>`, con la versión leída del lock que instala `npm ci`. No hay `restore-keys`, así que una versión nueva nunca restaura navegadores antiguos: `cache-hit` es `false` y se hace la instalación completa.
- **Condiciones correctas.** Según el `action.yml` de `actions/cache@v6`, `cache-hit` indica una coincidencia exacta con la clave principal. Las salidas de los pasos son cadenas, así que comparar con `'true'` es lo correcto. Las dos condiciones son complementarias: siempre se ejecuta exactamente uno de los dos pasos. Si la salida faltara o estuviera vacía, se iría por la instalación completa, que es el lado seguro.
- **`actions/cache@v6` existe.** Lo he comprobado con `gh api`:
  - la etiqueta `v6` existe y apunta al commit `55cc834`;
  - hay versiones `v6.0.0` (2026-06-23) y `v6.1.0` (2026-06-26);
  - su `action.yml` usa `node24` y declara la salida `cache-hit`.

  Usar la etiqueta mayor es coherente con `actions/checkout@v7`, `actions/setup-node@v7` y `actions/upload-artifact@v7` del mismo fichero.

## Criterios de aceptación

- [x] **Caché de `~/.cache/ms-playwright` con una clave que incluye la versión instalada de `@playwright/test`.** `ci.yml:52-60`.
- [x] **Con caché, solo `playwright install-deps`; sin caché, instalación completa.** `ci.yml:64-71`. Los dos pasos instalan lo mismo que antes (`chromium webkit`), así que no cambia qué navegadores se usan.
- [x] **El paso de instalación tiene su propio `timeout-minutes`.** `timeout-minutes: 8` en los dos pasos (`ci.yml:66` y `:70`), por debajo de los 20 min del trabajo.
- [ ] **Demostración en el PR: una ejecución que llena la caché y otra que la aprovecha, con los tiempos.** **Pendiente.** Solo se puede comprobar en GitHub y le corresponde al Orquestador en el PR. No forma parte de este veredicto, pero el issue no debe cerrarse sin ella.

## Directrices

- **D-01 a D-04.** Ejecutadas completas; todas pasan (tabla de arriba).
- **D-05 a D-07.** No aplican: no hay funciones de `src/lib/`, flujos de usuario ni tablas nuevas.
- **D-08.** Sin secretos. La clave de caché y los pasos nuevos solo usan `runner.os`, `runner.arch` y la salida del paso de versión. No se añaden `secrets.*` ni `vars.*`.
- **D-09 a D-23 y D-26 a D-33.** No aplican: no se toca código de la aplicación, base de datos ni interfaz.
- **D-13.** El trabajo e2e sigue compilando y probando contra Supabase local. Los pasos de Supabase, build y pruebas no cambian.
- **D-24.** Se cumplen los tres criterios comprobables en local, y el cuarto queda pendiente del PR. Nada fuera de alcance: el diff con `develop` solo toca el trabajo `e2e` de `ci.yml`, sin cambios en pruebas ni en la aplicación. `git status` lo confirma tras ejecutar todas las pruebas.
- **D-25.** No hay entrada en `CHANGELOG.md`, y es correcto: la CI no es visible para el usuario. Los commits con Conventional Commits los hará el Orquestador (por ejemplo, `ci: caché de los navegadores de Playwright` o `chore: ...`).

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **La caché solo se guarda si el trabajo termina bien.** El `post-if` de `actions/cache@v6` es `success()`. Si las e2e fallan en la ejecución que no encontró caché, los navegadores no se guardan y la siguiente ejecución vuelve a descargarlos. No es un problema de esta rama, pero conviene saberlo al hacer la demostración: la primera ejecución tiene que salir en verde para que la segunda la aproveche. Si en el futuro se quiere guardar la caché aunque fallen las pruebas, se puede separar en `actions/cache/restore` y `actions/cache/save` con `if: always()`.
- **La caché se limita a cada rama.** GitHub solo comparte la caché de un PR con ese mismo PR, y la de la rama base con sus PR. Por eso:
  - la demostración funciona con dos ejecuciones del mismo PR (por ejemplo, un segundo push o «Re-run jobs»);
  - el primer push a `develop` tras el merge volverá a hacer la instalación completa, y a partir de ahí los PR contra `develop` la aprovecharán.
- **Ejecución con caché.** `install-deps` sigue usando `apt-get` (necesita `sudo` y red), así que también puede atascarse, aunque es mucho más ligero que descargar los navegadores. Lo cubre el mismo `timeout-minutes: 8`.
- **Comentario de las líneas 61-63.** Dice que la instalación «normal» tarda menos de 1-2 min. En el PR #12 se vieron 40 s y 6 min. No es un fallo, pero la demostración del PR dará la cifra real y conviene que el comentario no la contradiga.
