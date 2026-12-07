# Revisión 004 · feature/1-login-taller · ronda 4

**Veredicto:** APROBADO

## Pruebas automáticas

| Comprobación | Resultado                                                                            |
| ------------ | ------------------------------------------------------------------------------------ |
| format:check | ✅                                                                                   |
| lint         | ✅ (sin errores ni avisos)                                                           |
| typecheck    | ✅                                                                                   |
| test         | ✅ (30 pruebas, 4 ficheros)                                                          |
| build        | ✅                                                                                   |
| test:e2e     | ✅ (8 pruebas × 3 dispositivos + 9 de BD = 33), 3 de 3 ejecuciones limpias, código 0 |

Estabilidad comprobada por mí:

- 3 ejecuciones completas seguidas de `npm run test:e2e`: 33 de 33 en cada una (19,9 s, 17,4 s y 15,3 s), sin errores `⨯` en el log del servidor.
- Prueba nueva con `-g "borra el usuario" --repeat-each=10`, dos tandas: 30 de 30 y 30 de 30.
- Mi prueba de reproducción del bucle de la ronda 2 (fuera del repositorio): 4 peticiones al servidor en 6 s y URL final `/login`. No hay bucle.
- Había un Chrome huérfano (PID 46224) con un 0 % de CPU durante las pruebas, así que no ha influido en los tiempos.

## Criterios de aceptación

- [x] **Inicio de sesión con email y contraseña (Supabase Auth), sin registro público.** Server Action con Zod (`src/app/login/actions.ts`), `enable_signup: false` y la prueba `e2e/signup-disabled.db.spec.ts`. El paso manual en producción está documentado en el README.
- [x] **Tabla `workshops` con RLS, un taller por usuario, creado al primer acceso.**
  - Migración nueva con `not null`, `check`, `unique(owner_id)` y céntimos enteros.
  - RLS con políticas de `select`, `insert`, `update` y `delete`.
  - 8 pruebas de aislamiento y de restricciones de base de datos.
  - E2e de creación del taller al primer acceso.
- [x] **Rutas privadas protegidas: sin sesión, redirige a `/login`.**
  - El proxy redirige cuando no hay token válido.
  - `requireUser()` hace de segunda barrera.
  - Si el usuario está borrado con token vigente, acaba en `/login` con las cookies `sb-*` borradas. La e2e exige exactamente `["/customers", "/login"]`.
- [x] **Cerrar sesión.** Server Action con comprobación de sesión y error en español. Hay e2e.
- [x] **Navegación móvil y escritorio (Panel, Clientes, Vehículos, Órdenes).** Hay e2e en los 3 perfiles, con `aria-current`, 360 px sin scroll horizontal y enlaces de al menos 44 px.
- [x] **Mensajes de error en español.**
  - Credenciales incorrectas, validación por campo, límite de intentos, usuario desactivado y error genérico.
  - «No se ha podido comprobar la sesión.» y las páginas `error.tsx` con `ErrorPanel`.

## Fallos

Ninguno.

## Revisión de los cambios de esta ronda

- **Vuelta a `getClaims()` y uso de `getUser()` solo en `/login`.** He seguido cada camino:
  - **Usuario borrado:** `getCurrentWorkshop` recibe `23503` y redirige a `/login`. Allí el proxy pregunta a Auth, que rechaza la sesión, y se responde con las cookies borradas sin redirigir. No hay bucle.
  - **Auth no responde en `/login`:** se muestra el login sin redirigir, así que tampoco hay bucle.
  - **Usuario válido en `/login`:** redirige a `/`. La e2e lo comprueba con un 307.
  - **Carga:** la llamada a Auth queda limitada a `/login`, y los tiempos de la suite vuelven a los de las rondas 1 y 2.
- **Borrado de cookies en `clearAuthCookies`** (`src/lib/supabase/proxy.ts:84-91`). Pone `maxAge: 0` y `expires` en 1970 con `path: "/"`, el mismo que usa `@supabase/ssr`. La e2e lo comprueba, y en esta ronda no ha vuelto a quedar ninguna cookie en 3 ejecuciones completas y 20 repeticiones.
- **La rama de `23503` en `workshops.ts` ya tiene prueba.** Con `getClaims()` en el proxy, la e2e «si el administrador borra el usuario…» pasa justo por ese camino.
- **`AuthInvalidJwtError` como sesión rechazada** (`src/lib/auth-session.ts:25`), con su prueba unitaria (D-05).
- **Reintentos en `e2e/support/users.ts:28-45`.** Los considero aceptables según las directrices:
  - solo afectan a preparar y limpiar datos (crear y borrar usuarios con la clave de administración), nunca a lo que se prueba;
  - solo saltan ante errores transitorios (5xx, estado 0 o «timed out»), con un máximo de 4 intentos;
  - si se agotan, la prueba falla con un mensaje claro;
  - no desactivan ni omiten ninguna prueba (D-02).
- **`workers: 4` en local.** Es razonable y no afecta a la CI, que usa 1.
- **Email no controlado con `defaultValue`.** Es razonable:
  - la acción devuelve solo el email, nunca la contraseña (D-12: es un campo que la interfaz necesita);
  - React escapa el valor;
  - entra en el criterio de inicio de sesión, así que no es fuera de alcance (D-24);
  - la e2e de credenciales incorrectas comprueba que el email se conserva.

## Observaciones (no bloquean)

- **Email sin validar en la respuesta.** Si la validación falla, `src/app/login/actions.ts:18-19` devuelve el email _sin validar_ (recortado a 254 caracteres) para volver a mostrarlo. No se usa para nada más que repintar el campo, así que no lo considero incumplimiento de D-11, pero lo dejo anotado. Tampoco hay una e2e que compruebe que el email se conserva tras un error de validación (sí tras credenciales incorrectas).
- **Bloqueo y revocación de sesión con token vigente.** Con `getClaims()`, un usuario _bloqueado_ (no borrado) o una sesión revocada siguen funcionando hasta que caduca el token, porque el taller existe y no hay `23503`. Es el comportamiento estándar de Supabase con validación local y la administración de usuarios queda fuera de alcance. Si algún día se bloquean usuarios, convendría revisarlo.
- **Pendientes de rondas anteriores:**
  - `src/app/error.tsx` y `src/app/(app)/error.tsx` son envoltorios idénticos de `ErrorPanel`;
  - `ErrorPanel` recibe `error` sin usarlo;
  - `sign_in_sign_ups` está a 1000 solo en local.
- **Antes del PR:** CHANGELOG y commits quedan para el Orquestador después de este veredicto (D-25).
