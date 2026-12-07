# Revisión 003 · feature/1-login-taller · ronda 3

**Veredicto:** RECHAZADO

## Pruebas automáticas

| Comprobación | Resultado                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| format:check | ✅                                                                                                                      |
| lint         | ✅ (sin errores ni avisos)                                                                                              |
| typecheck    | ✅                                                                                                                      |
| test         | ✅ (29 pruebas, 4 ficheros)                                                                                             |
| build        | ✅                                                                                                                      |
| test:e2e     | ❌ inestable: 1.ª ejecución, 4 fallos y 29 aprobadas (código 1); 2.ª y 3.ª, 33 aprobadas (8 × 3 dispositivos + 9 de BD) |

Ejecuciones adicionales de la prueba nueva sola (`-g "borra el usuario" --repeat-each=10`, 30 ejecuciones):

- 1.ª tanda: 5 fallos (escritorio, tiempo agotado en `loginThroughUi`, `e2e/support/users.ts:87`).
- 2.ª tanda: 30 de 30 aprobadas.

Duración de la suite completa:

- Rondas 1 y 2: 23,1 s y 18,1 s (30 pruebas).
- Ronda 3: 59,2 s, 40,6 s y 32,5 s (33 pruebas).

## Criterios de aceptación

- [x] **Inicio de sesión con email y contraseña, sin registro público.** Sin cambios en la acción y en `signup-disabled.db.spec.ts`.
- [x] **Tabla `workshops` con RLS, un taller por usuario, creado al primer acceso.** La migración no cambia. Las pruebas de aislamiento pasan cuando la suite no se atasca (ver fallo 1).
- [x] **Rutas privadas protegidas.** Sin sesión, redirige a `/login`. Con un usuario borrado, ahora también acaba en `/login`. He vuelto a ejecutar mi prueba de reproducción del bucle de la ronda 2: 2 navegaciones y 3 peticiones en 6 s, URL final `/login` con el formulario visible. **Bucle corregido.**
- [x] **Cerrar sesión.** Hay e2e. Falló una vez por tiempo agotado de Auth al limpiar (ver fallo 1).
- [x] **Navegación móvil y escritorio.** Hay e2e. Falló una vez en iPhone porque la navegación no llegó a `/work-orders` en 5 s (ver fallo 1).
- [x] **Mensajes de error en español.** Si Auth falla de forma transitoria, se muestra «No se ha podido comprobar la sesión.» a través de `ErrorPanel`. Lo demás no cambia.

## Fallos

1. **D-04** · `e2e/auth.spec.ts:126-129` y la suite en general
   - **Qué falla:** `npm run test:e2e` no pasa de forma fiable. La primera ejecución completa de esta ronda terminó con código 1 y 4 fallos:
     - **[escritorio] «si el administrador borra el usuario…»** (`e2e/auth.spec.ts:129`): queda la cookie `sb-127-auth-token` con valor vacío y caducidad de sesión (`expires: -1`) en lugar de desaparecer. Las cookies de la sesión rechazada no se borran siempre.
     - **[iphone] «inicia sesión, crea el taller…»** (`e2e/auth.spec.ts:64`): se queda en `/vehicles` y no llega a `/work-orders` en 5 s.
     - **[iphone] «cierra sesión…»** y **[aislamiento] «no se puede crear un taller a nombre de otro usuario»**: `deleteTestUser` falla con `Processing this request timed out, please retry after a moment.` (Supabase Auth saturado).
   - Además, en una tanda de 10 repeticiones de la prueba nueva fallaron 5, todas en escritorio, por tiempo agotado al iniciar sesión.
   - **Causa probable:** antes de esta ronda, tres ejecuciones completas pasaron sin un solo error y en unos 20 s. Ahora la suite tarda entre 1,5 y 3 veces más y aparecen tiempos agotados de Auth. Encaja con el cambio de `getClaims()` (validación local) a `getUser()` (petición a Supabase Auth), que se hace dos veces por petición:
     - en el proxy, `src/lib/supabase/proxy.ts:40-43`, para todas las rutas que cubre el matcher, incluidas las precargas RSC de los cuatro enlaces de navegación;
     - y otra vez en la página, `src/lib/data/auth.ts:16-19`.
   - **Por qué importa:**
     - Una suite que falla de forma intermitente no da garantías. En la CI, con `retries: 2`, puede esconder el problema en vez de resolverlo.
     - El residuo de cookie es justo lo que la prueba nueva debe garantizar.
   - **Qué se espera:**
     - Que `npm run test:e2e` pase de forma repetible. Como referencia, varias ejecuciones completas seguidas sin fallos y la prueba nueva con `--repeat-each=10` sin fallos.
     - Que se aclare y se corrija por qué a veces queda la cookie `sb-*-auth-token` vacía.
     - Que se reduzca la carga sobre Auth. Por ejemplo:
       - seguir con `getClaims()` en el proxy para las rutas normales y consultar a Auth solo cuando haga falta (al fallar la creación del taller, o en la capa de datos);
       - o no repetir la comprobación en proxy y página para la misma petición.

## Observaciones (no bloquean)

- **Correcto en esta ronda:**
  - `src/lib/auth-session.ts` es lógica pura con pruebas que cubren casos límite: objeto vacío, código vacío, `toString`, 0, 500 y 503 (D-05).
  - El proxy distingue «sin sesión» (no llama a `signOut`), «rechazada» (`signOut({ scope: "local" })` y redirección que conserva las cookies de borrado) y «transitorio» (no cierra la sesión y la página muestra el error en español).
  - `deleteTestUser` tolera el 404, cosa razonable para la prueba nueva.
- **Sin otros caminos de bucle.** No he encontrado ninguno más: proxy y página usan el mismo criterio (`getUser` más `isSessionRejected`), y la redirección por `23503` en `workshops.ts` acaba en `/login`, donde el proxy rechaza la sesión y borra las cookies. Si en la próxima ronda se vuelve a `getClaims()` en el proxy, hay que asegurar que ese camino no reabre el bucle de la ronda 2 (proxy da la sesión por buena, la página por mala). La prueba nueva debe seguir cubriéndolo.
- **Rama de `23503` sin prueba.** El caso de carrera de `workshops.ts:49-51` sigue sin prueba propia. Es difícil de provocar y ahora es un caso residual, así que no lo cuento como fallo.
- **Siguen pendientes de la ronda 1** (sin bloquear): los dos `error.tsx` iguales, `error` sin usar en `ErrorPanel` y `sign_in_sign_ups` a 1000 solo en local.
- **CHANGELOG y commits:** los hace el Orquestador después del veredicto. No se cuentan en esta ronda.
