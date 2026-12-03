# Revisión 002 · feature/1-login-taller · ronda 2

**Veredicto:** RECHAZADO

## Pruebas automáticas

| Comprobación | Resultado                                                                |
| ------------ | ------------------------------------------------------------------------ |
| format:check | ✅                                                                       |
| lint         | ✅ (sin errores ni avisos)                                               |
| typecheck    | ✅                                                                       |
| test         | ✅ (22 pruebas, 3 ficheros)                                              |
| build        | ✅                                                                       |
| test:e2e     | ✅ (7 pruebas × 3 dispositivos + 9 de aislamiento/BD sin navegador = 30) |

Todas terminan con código de salida 0. En esta ronda el log del servidor de la e2e ya no muestra el error `23503`.

## Criterios de aceptación

- [x] **Inicio de sesión con email y contraseña, sin registro público.** Sin cambios desde la ronda 1: Server Action con Zod, `enable_signup: false` y la prueba `signup-disabled.db.spec.ts`.
- [x] **Tabla `workshops` con RLS, un taller por usuario, creado al primer acceso.** Sin cambios en la migración. Las 9 pruebas de aislamiento pasan.
- [x] **Rutas privadas protegidas, sin sesión redirige a `/login`.** Se cumple para usuarios sin sesión, con e2e. El caso del usuario borrado se trata en _Fallos_.
- [x] **Cerrar sesión.** Hay e2e.
- [x] **Navegación móvil y escritorio.** Hay e2e en los 3 perfiles, que comprueba 360 px y 44 px.
- [x] **Mensajes de error en español.** Los de login y las páginas de error se mantienen. El caso nuevo de `workshops.ts` no muestra ningún mensaje (ver fallo 1).

## Fallos

1. **D-18** · `src/lib/data/workshops.ts:49-51`
   - **Qué falla:** el cambio nuevo provoca un bucle de redirecciones infinito y el usuario nunca ve un mensaje. Lo he reproducido contra Supabase local con una prueba temporal fuera del repositorio:
     1. Login por la interfaz.
     2. El administrador borra el usuario.
     3. Se visita `/customers`.
   - **Resultado:** 191 navegaciones y unas 280 peticiones al servidor en 6 segundos. La pantalla se queda en «Cargando taller…» sin salir nunca.
   - **Causa:**
     - `redirect("/login")` no cierra la sesión. Las cookies siguen ahí con un token firmado y vigente.
     - `getClaims()`, en `src/lib/supabase/proxy.ts:37` y en `src/lib/data/auth.ts:14`, valida el JWT sin consultar si el usuario sigue existiendo, así que lo da por autenticado.
     - Por eso el proxy manda `/login` → `/` (`src/lib/supabase/proxy.ts:44-46`), `getCurrentWorkshop` vuelve a fallar con `23503` y vuelve a redirigir a `/login`, sin fin.
   - **Por qué importa:**
     - En la ronda 1 este mismo caso mostraba el `ErrorPanel` en español. Ahora es peor: el navegador martillea el servidor y Supabase, y el usuario no sabe qué pasa.
     - Además, `redirect()` va dentro de un `<Suspense>` (`src/app/(app)/layout.tsx:15-17` y `src/app/(app)/page.tsx:12-14`). La respuesta ya ha salido con 200 y la redirección la hace el cliente, así que el bucle no lo corta el límite de redirecciones HTTP del navegador.
   - **Qué se espera:** que un usuario borrado con token aún vigente termine en `/login` con las cookies de sesión borradas y sin bucle, o bien que vea un mensaje claro en español. Por ejemplo:
     - redirigir a un Route Handler o Server Action que llame a `signOut()` (que sí puede escribir cookies) antes de ir a `/login`;
     - o volver a lanzar el error para que lo recoja el `ErrorPanel`.

2. **D-06** · `e2e/auth.spec.ts`
   - **Qué falta:** el comportamiento nuevo (usuario borrado con sesión vigente) no tiene ninguna prueba. Si un comportamiento nuevo no tiene prueba, es un fallo aunque funcione, y aquí además no funciona.
   - **Qué se espera:** una e2e que inicie sesión, borre el usuario con `deleteTestUser`, navegue a una ruta privada y compruebe que acaba en `/login` de forma estable (o en el mensaje de error elegido), sin navegaciones repetidas. Por ejemplo, contando eventos `framenavigated` o comprobando que la URL se mantiene unos segundos. Debe pasar en los 3 perfiles.

## Observaciones (no bloquean)

- El fallo D-01 de la ronda 1 está corregido: `e2e/support/test.ts:11` usa `provide` y `npm run lint` pasa limpio sin `eslint-disable`.
- En la ronda 1 el error `23503` lo provocaba la limpieza de la e2e (`afterEach` borra el usuario con renders en curso). Si la solución es cerrar la sesión, ese ruido del log debería desaparecer igual.
- Se mantienen las observaciones no bloqueantes de la ronda 1: los dos `error.tsx` iguales, `error` sin usar en `ErrorPanel` y `sign_in_sign_ups` a 1000 solo en local.
- CHANGELOG y commits quedan para el Orquestador después del veredicto, como se ha indicado. No se cuentan en esta ronda.
