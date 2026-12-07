# Revisión 001 · feature/1-login-taller · ronda 1

**Veredicto:** RECHAZADO

## Pruebas automáticas

| Comprobación | Resultado                                                                |
| ------------ | ------------------------------------------------------------------------ |
| format:check | ✅                                                                       |
| lint         | ❌ (1 error en `e2e/support/test.ts`)                                    |
| typecheck    | ✅                                                                       |
| test         | ✅ (22 pruebas, 3 ficheros)                                              |
| build        | ✅                                                                       |
| test:e2e     | ✅ (7 pruebas × 3 dispositivos + 9 de aislamiento/BD sin navegador = 30) |

## Criterios de aceptación

- [x] Inicio de sesión con email y contraseña (Supabase Auth), sin registro público: `src/app/login/actions.ts` valida con Zod y llama a `signInWithPassword`. `enable_signup: false` en `supabase/config.jsonc`, cubierto por `e2e/signup-disabled.db.spec.ts`. El README documenta que en producción hay que desactivarlo a mano.
- [x] Tabla `workshops` (nombre, CIF opcional, precio/hora en céntimos) con RLS y las cuatro políticas. Un taller por usuario (`owner_id unique`). Se crea al primer acceso en `getCurrentWorkshop` (upsert con `ignoreDuplicates`), cubierto por la e2e «inicia sesión, crea el taller al primer acceso…».
- [x] Rutas privadas protegidas: `src/proxy.ts` y `src/lib/supabase/proxy.ts` redirigen a `/login`. `requireUser()` es una segunda barrera en la capa de datos. Hay e2e para las cuatro rutas.
- [x] Cerrar sesión: la Server Action `logout` comprueba la sesión, gestiona el error y redirige. Hay e2e que comprueba que después se vuelve a exigir el login.
- [x] Navegación móvil (barra inferior) y escritorio (columna lateral) con Panel, Clientes, Vehículos y Órdenes. Hay e2e en los 3 perfiles que comprueba también `aria-current`, que no hay scroll horizontal a 360 px y que los enlaces miden al menos 44 px.
- [x] Mensajes de error en español: credenciales incorrectas, validación por campo, límite de intentos, usuario desactivado, error genérico y fronteras `error.tsx`.

## Fallos

1. **D-01** · `e2e/support/test.ts:17` · `npm run lint` falla con `react-hooks/rules-of-hooks`: el parámetro `use` del fixture de Playwright (`page: async ({ page }, use) => { ... await use(page); }`) se toma por el hook `use` de React. La directriz exige que el lint pase sin errores ni avisos, y la CI (`npm run lint` en el job `calidad`) también fallaría. Se espera que `npm run lint` termine limpio sin desactivar la regla con `eslint-disable` en línea. Por ejemplo, renombrando el parámetro del fixture (`provide`, `runTest`...) o, si se prefiere una regla de configuración, quitando `react-hooks` solo para `e2e/**` en `eslint.config.mjs` y justificándolo.

## Observaciones (no bloquean)

- Durante la e2e, el servidor registra dos veces `Error: No se ha podido crear el taller.` con la causa `23503` (`workshops_owner_id_fkey`). Ocurre porque `afterEach` borra el usuario mientras queda algún render en curso con su token, que sigue siendo válido. Las pruebas pasan y el usuario vería el `ErrorPanel` en español, pero ensucia los registros. Convendría confirmar que no se debe a otra cosa.
- `src/app/error.tsx` y `src/app/(app)/error.tsx` son envoltorios idénticos de `ErrorPanel`. Es aceptable porque reutilizan el componente, pero quizá baste con la frontera raíz.
- `ErrorPanel` recibe `error` y no lo usa. Es correcto para no mostrar detalles internos. Si `ErrorPanelProps` se va a reutilizar, se podría tipar como `Error & { digest?: string }`.
- D-25: falta la entrada en `CHANGELOG.md` (inicio de sesión, cierre de sesión y navegación son cambios visibles). Según el flujo la añade el Orquestador al cerrar, pero tiene que estar antes del PR. También quedan pendientes los commits, que ahora mismo están sin hacer.
- Las pruebas de aislamiento (`*.db.spec.ts`) se ejecutan en un cuarto proyecto, «aislamiento», sin navegador y una sola vez. Es razonable porque no dependen del dispositivo, y D-04 se cumple en los tres perfiles para las pruebas de interfaz.
- `supabase/config.jsonc` sube `sign_in_sign_ups` a 1000 solo en local. Está justificado por las e2e y no afecta a producción.
