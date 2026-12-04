# Revisión 019 · feature/6-panel-pendientes · ronda 1

**Veredicto:** APROBADO

Ronda 1 del issue #6 («Panel de pendientes»), con los criterios del cuerpo y de sus tres comentarios: la precisión de los criterios, el teléfono con `tel:` y el criterio añadido de que los talleres no se pueden borrar. He revisado `git diff develop...HEAD`, que son 3 commits sin push: `627028c`, `2ef371f` y `4b8fc04`.

**Base de datos verificada.** He ejecutado `npm run db:reset` antes de las e2e y todas las migraciones se aplican desde cero. La única migración que cambia es nueva (`A supabase/migrations/20261204083720_workshops_cannot_be_deleted.sql`). No se ha editado ninguna migración aplicada.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío.

## Pruebas automáticas

| Comprobación                            | Resultado                                                                                                       |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| format:check                            | ✅                                                                                                              |
| lint                                    | ✅ (sin avisos, `--max-warnings=0`)                                                                             |
| typecheck                               | ✅                                                                                                              |
| test                                    | ✅ (281 pruebas, 15 ficheros)                                                                                   |
| build                                   | ✅                                                                                                              |
| test:e2e (tras `npm run db:reset`)      | ✅ 161/161: 35 × 3 dispositivos (escritorio, Android e iPhone) + 56 de aislamiento; ninguna inestable           |
| e2e nuevas del panel                    | ✅ 6 pruebas × 3 dispositivos = 18 (`e2e/dashboard.spec.ts`)                                                    |
| e2e de BD nuevas o adaptadas (talleres) | ✅ `workshops-isolation.db.spec.ts:85` y `:101`, `work-order-status.db.spec.ts` (cascada con clave de servicio) |

## Puntos pedidos por el Orquestador

1. **Migración nueva (D-13 y criterio añadido).** `20261204083720_workshops_cannot_be_deleted.sql` hace `revoke delete … from authenticated` y `drop policy "workshops_delete_own"`, que es justo lo que pidió el responsable. `create_workshops` no se toca. La prueba `workshops-isolation.db.spec.ts:101` comprueba tres cosas: el dueño recibe `42501` al borrar su taller por id, y también al filtrar por `owner_id`; el taller sigue existiendo, comprobado con el dueño y con la clave de servicio; y sin sesión también se recibe `42501`. La prueba de otro usuario (`:85`) se ha adaptado a `42501` y sigue comprobando que el taller existe.
2. **Prueba de cascada modificada (`e2e/work-order-status.db.spec.ts:376`). No se ha debilitado.** La excepción de los triggers de D-29 consiste en dejar borrar las órdenes bloqueadas cuando su taller ya no existe (`20261204073755…sql:193` y `:290`). Antes, la prueba la ejercía borrando el taller por la API. Ahora la ejerce borrando el usuario de Auth, y la cascada sigue pasando por `workshops → work_orders/lines/status_changes`. Sigue comprobando, con la clave de servicio, que no quedan órdenes, líneas ni historial de una orden entregada y de una rechazada. Además se ha añadido la aserción de que el dueño no puede borrar su taller (`42501`). Que `afterEach` vuelva a borrar el usuario no da problemas: `deleteTestUser` tolera el 404.
3. **Cascada `owner_id → auth.users`.** El responsable decidió mantenerla. Está documentada en la migración y en `docs/ARQUITECTURA.md`. No es un fallo.
4. **Teléfono.** El `href` sale de `phoneHref`, que da `tel:+34612345678`. El texto sale de `formatPhone` («612 345 678»). El nombre accesible es «Llamar a Ana García, 612 345 678». El enlace usa `buttonClasses` (`min-h-11 min-w-11`) y `w-full`, así que mide al menos 44 px. La e2e (`dashboard.spec.ts:150-153`) comprueba el `href`, el texto y el nombre accesible, y `expectFitsAndTouchable` a 360 px mide el tamaño en los tres perfiles. El enlace va fuera de la tarjeta para no anidar enlaces, y está bien hecho.
5. **Estado de error por sección sin prueba automática.** D-22 exige que el estado exista, y existe: `SectionErrorBoundary` (`catchError` de `next/error`, documentado en `node_modules/next/dist/docs/app/api-reference/functions/catchError.md`) con mensaje en español, `role="alert"` y «Reintentar» en cada sección. D-06 pide e2e de los flujos de usuario, y un fallo de carga no es un flujo. D-05 se aplica a `src/lib/`, y el componente no está ahí. Ninguna directriz exige probarlo automáticamente. La revisión 018 aceptó el mismo criterio con `error.tsx`. Lo dejo en Observaciones.
6. **Decisiones de Develop fuera del encargo:**
   - **Valores del filtro en español (`?estado=en-taller`).** Se validan en servidor con Zod (`workOrderStatusFilterSchema`), que cumple D-11, y tienen pruebas de valores no válidos, nombres internos, `toString` o `constructor`, cadenas largas y valores repetidos (D-05). La e2e recorre el filtro. Encaja con el criterio «`/work-orders?estado=…`, filtro nuevo validado en servidor».
   - **«Desde cuándo» por `created_at`.** Es correcto: una orden nace «presupuestada» y no puede volver a ese estado (D-28), así que `created_at` es el momento en que empezó a esperar. `daysSince` y `formatDaysAgo` cuentan en hora de España, con pruebas del cambio de hora, de fechas futuras y de fechas no válidas.
   - **6 consultas de conteo** (`head: true`, sin traer filas). Cumplen D-12 y el criterio de no cargar todas las órdenes. Ver Observaciones.
   - **`catchError` por sección.** Es la API documentada de esta versión de Next. Cumple D-18 y D-22.
   - **Sin índice sobre `status`.** Ninguna directriz lo exige. Ver Observaciones.

## Revisión por directrices

- **D-01 a D-04.** Pasan todas, como se ve en la tabla.
- **D-05.** Todas las funciones nuevas de `src/lib/` tienen pruebas con casos límite: `phoneHref`, `daysSince`, `formatDaysAgo`, `formatWorkOrderCount` (0, 1, negativos, decimales, `NaN` e `Infinity`), `readWorkOrderStatusFilter` y `workOrdersByStatusHref`, esta última con ida y vuelta para los 6 estados.
- **D-06.** La e2e recorre recuentos con ceros, las tres listas (orden, campos y enlace a la ficha), el teléfono, «Ver todas» con más de 10 (10 de 12), el listado filtrado con su vacío propio y su «Ver todas», el filtro no válido, el buscador por matrícula y el ajuste a 360 px con objetivos de 44 px. Todo en los tres perfiles.
- **D-07.** No hay tablas nuevas. La e2e `dashboard.spec.ts:242` comprueba, como pedía el issue, que el panel no muestra órdenes de otro taller con órdenes en todos los estados.
- **D-08.** No hay secretos.
- **D-09.** Las demás tablas no cambian. La de talleres pierde el borrado por orden expresa del responsable. Ver Observaciones.
- **D-10.** Cada función de `src/lib/data/dashboard.ts` llama a `requireUser()` antes de consultar. No hay acciones nuevas.
- **D-11.** El filtro `?estado=` se valida con Zod. La búsqueda reutiliza `SearchForm` y `readSearchQuery`, que ya existían.
- **D-12.** `dashboard.ts` empieza con `import "server-only"`. Las consultas piden solo los campos que se muestran. Las líneas solo se traen para los 10 presupuestos visibles, para calcular su total.
- **D-13 y D-15.** Hay una migración nueva y el bloqueo se impone en la base de datos.
- **D-14.** Los totales se calculan con `calculateTotals`, en céntimos enteros.
- **D-16.** Sin `any`, `@ts-ignore`, `console.log` ni código comentado.
- **D-17.** Se reutilizan `WorkOrderCard`, `EmptyState`, `ButtonLink` y `SearchForm`. `VehicleSearchForm` se extrae a un componente compartido por Vehículos y el Panel. `madridYear` y `euros` pasan de `work-orders.spec.ts` a `e2e/support/test.ts`. Los `tel:+34…` repetidos en 3 fichas pasan a `phoneHref`.
- **D-18.** Cada consulta lanza un error si falla, y lo captura la frontera de su sección con un mensaje en español. No hay promesas sueltas.
- **D-19.** Los nombres del código están en inglés y los textos en español, sin faltas.
- **D-20, D-21 y D-22.** Se muestran tarjetas en todas las anchuras. `expectFitsAndTouchable` pasa a 360 px, en el panel y en el listado filtrado. Cada lista tiene estado vacío propio, carga (`Suspense` con `role="status"`) y error.
- **D-24.** Se cumplen todos los criterios y no hay gráficos, importes por periodo ni presupuesto imprimible.
- **D-25.** Los 3 commits siguen Conventional Commits en español, con autor `jcmginer` y sin menciones a IA. `CHANGELOG.md` tiene entradas en «Añadido» y «Cambiado».

## Criterios de aceptación

- [x] Panel (`/`) con lo nuevo encima de los datos del taller, que se mantienen debajo con el enlace a «Ajustes del taller».
- [x] Recuento de los 6 estados de D-28, con los que están a 0. Cada uno enlaza a `/work-orders?estado=…`, y el filtro es nuevo y se valida en servidor.
- [x] Presupuestos pendientes: los más antiguos primero, con número, matrícula, cliente, total y desde cuándo esperan.
- [x] Coches en taller: número, matrícula, marca y modelo, y avería.
- [x] Listos para entregar: número, matrícula, cliente y teléfono con enlace `tel:`.
- [x] Cada fila enlaza a la ficha. Se muestran como mucho 10, con «Ver todas» al listado filtrado si hay más.
- [x] Buscador por matrícula que lleva a `/vehicles?q=…` y reutiliza `SearchForm`.
- [x] Estado vacío propio, de carga y de error por lista. Tarjetas en móvil, sin scroll horizontal, con objetivos de 44 px o más.
- [x] Consultas con RLS y solo los campos necesarios, sin cargar las líneas de todas las órdenes.
- [x] Pruebas unitarias de la lógica nueva y e2e de recuentos, listas, teléfono, enlaces, vacíos y aislamiento en los tres perfiles.
- [x] Teléfono: `href` `tel:+34…`, texto con `formatPhone`, nombre accesible «Llamar a …», 44 × 44 px o más, y `href` comprobado en la e2e.
- [x] Los talleres no se pueden borrar: hay migración nueva (`revoke` y `drop policy`), la app no ofrece la acción, el dueño recibe `42501` y el taller sigue existiendo, y la prueba de otro usuario se ha adaptado.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **D-09, al pie de la letra.** La directriz pide políticas de `delete` en toda tabla de negocio, y `workshops` ya no tiene ninguna. Es más restrictivo que lo que exige la directriz, y lo pidió expresamente el responsable. Conviene ajustar el texto de D-09 para que contemple las tablas que no se borran, y que no salte en una revisión futura.
- **Estado de error sin prueba automática.** Ninguna directriz lo exige y existe en las 4 secciones. Si se quiere asegurar, una e2e podría forzar el fallo de una consulta, por ejemplo interceptando la petición a Supabase en servidor, lo que no es trivial con RSC. Lo decide el responsable.
- **6 consultas de conteo.** Son ligeras (`head: true`) y van en paralelo, pero son 6 idas y vueltas por cada carga del panel. Una función SQL con `group by status` lo haría en una sola. No hace falta con el volumen de un taller.
- **Sin índice sobre `work_orders.status`.** Las listas y los conteos filtran por `status` dentro del taller, y con pocas órdenes no se nota. Si crece, convendría un índice `(workshop_id, status)` en una migración nueva.
- **Cambios pequeños fuera del panel.** `phoneHref` sustituye a los `tel:+34${…}` de las fichas de cliente, vehículo y orden, y `WorkOrderCard` pasa a tener `status` y `totalCents` opcionales. Es una refactorización sin cambio visible, justificada por D-17. No la considero fuera de alcance.
- **Redundancia en `src/lib/data/work-orders.ts:131-133`.** `listWorkOrders` vuelve a comprobar `isWorkOrderStatus(status)` sobre un valor que ya está tipado y validado por Zod. Es inofensivo.
- `src/lib/format.test.ts:9` importa `formatDaysAgo` fuera del orden alfabético. El linter no lo exige.
