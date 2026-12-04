# Revisión 018 · feature/5-estados-orden · ronda 1

**Veredicto:** APROBADO

Ronda 1 del issue #5 («Estados de la orden y bloqueo de edición»). He revisado los cambios sin commit encima de `develop` (`e005e01`): la migración nueva `20261204073755_work_order_status_changes.sql`, `src/lib/work-order-status.ts` y sus pruebas, la ficha de la orden, las acciones, las rutas de líneas, `submit-button.tsx`, los ayudantes de `e2e/support/`, las dos especificaciones e2e nuevas, `CHANGELOG.md` y `docs/ARQUITECTURA.md`.

**Base de datos verificada.** He hecho `supabase db reset`: todas las migraciones se aplican desde cero. Los tipos que se generan, una vez formateados con prettier, coinciden con `src/lib/supabase/types.ts`, y el fichero ha quedado como lo dejó Develop.

**Build verificado.** Antes de cualquier ejecución con `CI=1` he lanzado `npm run build:e2e`. Así las e2e prueban el código actual.

## Pruebas automáticas

| Comprobación                                                                    | Resultado                                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| format:check                                                                    | ✅                                                           |
| lint                                                                            | ✅ (sin avisos, `--max-warnings=0`)                          |
| typecheck                                                                       | ✅                                                           |
| test                                                                            | ✅ (267 pruebas, 15 ficheros)                                |
| build                                                                           | ✅                                                           |
| `CI=1 npm run test:e2e` (tras `build:e2e`)                                      | ✅ 142/142, ninguna inestable (escritorio, Android e iPhone) |
| `CI=1 … work-order-status*.spec.ts --retries=0 --repeat-each=3`                 | ✅ 81/81 (5 pruebas de interfaz × 3 perfiles + 12 de BD, ×3) |
| La prueba de los 36 pares con una transición falsa en `src/lib/` (ver punto 5)  | ❌ falla, como se espera, en los dos sentidos                |
| Relleno del historial: `db reset --version` anterior + órdenes + `migration up` | ✅ un registro «quoted» por orden, con su `created_at`       |
| Concurrencia: entrega y alta de línea en dos sesiones `psql` simultáneas        | ✅ (ver punto 3)                                             |

D-13: todo se ha ejecutado contra Supabase local. Al terminar, `.next` es el build de `build:e2e` y ningún fichero contiene el host de producción (0 ficheros). La base local ha quedado reseteada con todas las migraciones. Las copias temporales de `$TMPDIR` están borradas. `src/lib/work-order-status.ts` está restaurado tal como lo dejó Develop, y `git worktree list` solo muestra el repositorio.

## Evaluación

1. **`change_work_order_status` (security definer) es segura** (D-09, D-10 y D-07). Está en `supabase/migrations/20261204073755_work_order_status_changes.sql:318-365`.
   - `set search_path = ''` y todos los nombres van calificados con su esquema.
   - El dueño se comprueba con `join workshops … w.owner_id = (select auth.uid())` (`:331-337`). No se fía de ningún `workshop_id` del cliente: la función solo recibe el id de la orden.
   - Si la orden es de otro taller, falla con `P0002`, igual que si no existiera, así que no revela nada. Lo prueba `e2e/work-order-status.db.spec.ts` («un taller no ve el historial de otro ni cambia el estado de sus órdenes»).
   - La transición la comprueba la propia función (GT003) y, además, el trigger `work_orders_50_check_update`, que salta también en el `update` que hace la función como `postgres`.
   - Permisos consultados en `pg_proc`: la función solo la pueden ejecutar `authenticated` y `service_role`; `anon` no. Con la clave de servicio `auth.uid()` es nulo, así que no encuentra ninguna orden.
   - Las funciones de los triggers solo las puede ejecutar `service_role`. `status` sigue sin permiso de `update`: `authenticated` solo puede actualizar la columna `description` (comprobado en `information_schema.column_privileges`).
2. **D-28 y D-29 los impone la base de datos por cualquier camino.**
   - La prueba «una orden entregada o rechazada no se puede modificar…» recorre, con la sesión del usuario y con la clave de servicio, estas operaciones: cambiar la descripción, borrar la orden, añadir, editar y borrar líneas, sacar una línea de la orden bloqueada, meter una en ella y reabrir la orden.
   - La excepción para el borrado en cascada (`:193` y `:290`) no abre un hueco. Solo se aplica cuando el taller ya no existe. Con la sesión del usuario el taller es visible, porque RLS solo le deja borrar órdenes de su taller. Con la clave de servicio también lo es.
   - El único camino para borrar una orden bloqueada es borrar el taller entero (o el usuario), que ya era posible antes de este issue (ver Observaciones).
   - Una línea con un `workshop_id` que no coincide con el de su orden pasaría el trigger sin encontrar la orden, pero la rechaza la clave foránea compuesta `(work_order_id, workshop_id)`, que se aplica también con la clave de servicio.
3. **Concurrencia: correcta.** Lo he comprobado con dos sesiones `psql` simultáneas.
   - Si una sesión entrega la orden y no confirma todavía, el alta de una línea en otra sesión espera y, al confirmarse la entrega, falla con GT004.
   - Si la línea se añade primero, la entrega espera a que esa transacción termine. La línea queda dentro, porque se añadió cuando la orden aún estaba lista.
   - `for update of o` (`:337`) y `for share` (`:286`) son incompatibles entre sí, así que funciona en los dos órdenes.
4. **Relleno del historial: correcto.** He reseteado la base a la migración anterior (`20261203225306`), he creado dos órdenes con fechas pasadas y he aplicado la migración nueva. Cada orden tiene un único registro «quoted» con `changed_at = created_at`. El `insert` (`:83-85`) va antes de crear los triggers, así que no se duplica.
5. **La prueba de los 36 pares detecta divergencias de verdad.** He cambiado temporalmente `WORK_ORDER_TRANSITIONS` en `src/lib/work-order-status.ts` de dos maneras y la prueba ha fallado en las dos:
   - con una transición de más (`approved → rejected`), falla con `approved → rejected · Expected: true, Received: false`;
   - con una de menos (`ready: []`), falla con `ready → delivered · Expected: false, Received: true`.

   Después he restaurado el fichero. La prueba compara también `work_order_status_locked` con `isWorkOrderLocked`, y aplica cada par con la función que usa la app.

6. **Interfaz.**
   - **D-23.** La confirmación se hace en la propia página, sin diálogo nativo. Es un `role="group"` con `aria-labelledby` que apunta a la pregunta. El foco pasa a la pregunta (`tabIndex={-1}`) al abrirla y vuelve al botón que la abrió al cancelar, y la e2e lo comprueba. Mientras se envía, todos los botones se deshabilitan (`disabled` en `SubmitButton`) y se muestra «Guardando…».
   - **D-20 y D-21.** La prueba de 360 px cubre la orden lista, la confirmación, la orden entregada y «añadir línea» con la orden entregada.
   - **D-22.** El historial tiene estado vacío, y la ficha sigue con su `Suspense` y con `(app)/error.tsx`.
   - **D-18 y D-19.** Todos los mensajes están en español y sin faltas. GT002 se traduce como «El estado de la orden ha cambiado mientras tanto (quizá en otra pestaña). Ahora está «Aceptada». Revisa la ficha actualizada.», y la ficha se revalida. GT004 al guardar o borrar líneas se traduce como «Esta orden está entregada o rechazada y ya no se puede modificar.».
   - **Fechas.** `formatDateTime` usa `Europe/Madrid` y está probada en invierno, en verano, con cambio de día y con el formato de fecha que devuelve la base de datos («3 de diciembre de 2026 a las 10:05»). La e2e compara cada `<time>` con su `datetime` formateado en hora de España.
7. **Alcance (D-24 y D-17): encaja.**
   - Llevar `visibleText` y `expectFitsAndTouchable` a `e2e/support/test.ts` evita copiarlos en la especificación nueva (D-17). Hacer exportable `adminClient` es necesario para probar los triggers con la clave de servicio.
   - El parámetro `disabled` de `SubmitButton` hace falta para D-23 cuando hay varios formularios en la ficha.
   - `ARQUITECTURA.md` documenta la tabla nueva y dónde se imponen las reglas.
   - No hay nada de #6 (panel de pendientes) ni de #7 (presupuesto imprimible), ni se deshacen cambios de estado ni se añade ningún botón de borrar órdenes.
8. **Resto de directrices.**
   - D-05: `work-order-status.test.ts` cubre todas las transiciones válidas, todos los pares, el mismo estado, estados desconocidos (incluidos `toString` y `constructor`), los estados bloqueados y Zod.
   - D-06: hay e2e del ciclo completo hasta entregada, del rechazo y de otra pestaña que cambia el estado.
   - D-07 y D-09: la tabla nueva tiene RLS y las cuatro políticas, y se prueba el aislamiento de lectura, alta, cambio y borrado.
   - D-10 y D-11: la acción comprueba la sesión con `checkActionSession` y valida con Zod (`statusChangeSchema` y `workOrderIdSchema`).
   - D-12: `server-only` en el acceso a datos.
   - D-13: es una migración nueva y no se toca ninguna existente.
   - D-16: sin `any`, `@ts-ignore`, `console.log` ni `skip`.
   - D-25: hay tres entradas nuevas en `[Sin publicar]` de `CHANGELOG.md`. Los commits los hará el Orquestador.

## Criterios de aceptación

- [x] Transiciones de D-28 en `src/lib/work-order-status.ts`, con pruebas unitarias de todas las válidas, de una muestra de inválidas, del mismo estado y de estados desconocidos.
- [x] La base de datos rechaza las transiciones inválidas aunque se escriba directamente en la tabla, también con la clave de servicio (GT003), y una orden no puede nacer en otro estado que no sea presupuestada.
- [x] El estado solo cambia con `change_work_order_status` a través de una Server Action que comprueba la sesión. La función comprueba que la orden es del taller del usuario, y `status` sigue sin permiso de `update`.
- [x] La ficha muestra solo las acciones posibles, con los textos pedidos («Aceptar presupuesto», «Rechazar presupuesto», «Pasar a taller», «Marcar como lista», «Entregar»).
- [x] Rechazar y entregar piden confirmación antes de aplicarse.
- [x] Si otra pestaña ya cambió el estado, se muestra un error claro en español y la ficha se refresca.
- [x] Una orden entregada o rechazada no se puede editar (ni la descripción ni las líneas). La interfaz lo oculta y la base de datos lo impide, con pruebas de cada operación.
- [x] Cada cambio se registra en la misma transacción, con su fecha y hora. El alta es el primer registro («presupuestada»), y las órdenes ya existentes se rellenan.
- [x] La ficha muestra el historial con fecha y hora en hora de España.
- [x] El estado se ve en el listado y en la ficha, y se cumplen D-20 a D-23.
- [x] Pruebas de aislamiento de lo nuevo (D-07), e2e del ciclo completo hasta entregada con la orden bloqueada y e2e del rechazo (D-06).
- [x] No hay nada fuera de alcance (#6, #7, deshacer cambios de estado, borrar órdenes, avisos al cliente).

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Borrar el taller borra también las órdenes bloqueadas.** Es la excepción de la cascada, necesaria para poder borrar un usuario. La política `workshops_delete_own` (del issue #1) deja a cualquier usuario borrar su propio taller por la API, y con él todo su historial, entregadas incluidas. Este issue no lo cambia, pero conviene decidir si un taller con órdenes entregadas debe poder borrarse así. Puede tener implicaciones de conservación de facturas, y es materia de otro issue.
- **Datos de producción.** El relleno da por hecho que todas las órdenes existentes siguen presupuestadas. Antes de aplicar la migración en producción, conviene comprobar que ninguna se cambió a mano con la clave de servicio. Si alguna se cambió, su historial solo mostraría el alta.
- **Pruebas que faltan.** El relleno y la concurrencia no tienen prueba automática. Los he comprobado a mano (puntos 3 y 4). Una prueba de concurrencia sería frágil en e2e, así que no la exijo.
- **Atributo `datetime`.** En `src/app/(app)/work-orders/[id]/page.tsx:206`, el atributo `datetime` recibe el valor de Postgres con microsegundos (`…42.123456+00:00`). HTML solo admite hasta tres decimales. Los navegadores lo toleran, pero un validador lo marcaría.
- **Confirmación y Escape.** La confirmación no se cierra con Escape. No es un diálogo y la directriz no lo exige, pero sería cómodo.
- **Mensajes internos en inglés.** Los `raise exception` de la migración muestran el estado interno (p. ej. «delivered»). No llegan al usuario, porque la app los traduce por código.
