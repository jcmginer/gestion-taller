# Revisión 010 · feature/3-vehiculos · ronda 1

**Veredicto:** APROBADO

## Pruebas automáticas

| Comprobación | Resultado                                                                               |
| ------------ | --------------------------------------------------------------------------------------- |
| format:check | ✅                                                                                      |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                          |
| typecheck    | ✅                                                                                      |
| test         | ✅ (118 pruebas, 8 ficheros)                                                            |
| build        | ✅                                                                                      |
| test:e2e     | ✅ (18 pruebas × 3 dispositivos + 28 de BD = 82). Pasa en 5 de 9 ejecuciones; ver abajo |

- Las e2e se han ejecutado solo con `npm run test:e2e`, sin `CI` en el entorno, así que se usa `next dev` con las variables de Supabase local que inyecta `playwright.config.ts` (D-13). No se ha usado `next start` ni `CI=1`.
- La migración `20261203193902` está aplicada en la base local (`supabase migration list`).
- `src/lib/supabase/types.ts` coincide exactamente con lo que genera `supabase gen types --local`, una vez pasado por prettier.

### Fallos aislados de e2e por tiempo (punto 6 del encargo)

| Ejecución | Resultado                                                                                  | Duración | Carga (1 min) |
| --------- | ------------------------------------------------------------------------------------------ | -------- | ------------- |
| 1         | 82/82                                                                                      | 43 s     | 4,3           |
| 2         | 82/82                                                                                      | 38 s     | 9,4           |
| 3         | 80/82. Fallan dos de `vehicles-isolation.db.spec.ts` (`:71`, `:93`) a los 15 s             | 1,3 min  | 6,9           |
| —         | `vehicles-isolation.db.spec.ts` × 3 repeticiones: 30/30                                    | 43 s     | —             |
| 4         | 73/82. 9 fallos: auth, clientes (Android), vehículos (iPhone), clientes (BD)               | 2,3 min  | 4,4           |
| 5         | 75/82. 7 fallos: clientes (escritorio y Android), vehículos (iPhone), talleres (BD)        | 2,3 min  | —             |
| 6         | 74/82. 8 fallos: vehículos (escritorio e iPhone), auth y clientes (Android), talleres (BD) | 2,1 min  | 2,3           |
| 7         | 82/82                                                                                      | 40 s     | 8,7           |
| 8         | 82/82                                                                                      | 38 s     | 4,3           |
| 9         | 82/82                                                                                      | 53 s     | 4,2           |

No lo considero un fallo de D-04 de esta rama:

- **La causa es la infraestructura local, no el código.** En las ejecuciones lentas, los errores son `Processing this request timed out, please retry after a moment` de Supabase Auth al iniciar sesión (11 veces) y `canceling statement due to statement timeout` (`57014`) de Postgres en consultas triviales: `search_customers` (código de #13, sin cambios) y un `insert` de dos vehículos. Muchos fallos ni siquiera llegan a la aplicación: caen en `loginThroughUi` (`page.waitForURL("/")`) o en la siembra de datos.
- **Fallan también pruebas que esta rama no toca**: `auth.spec.ts:47` y `:76`, `customers.spec.ts:23`, `:82`, `:120`, `:178`, `:200`, `customers-isolation.db.spec.ts:139`, `:175`, `:222` y `workshops-isolation.db.spec.ts:74`, `:99`.
- **Es bimodal**: o la suite tarda unos 40 s y pasa entera, o tarda más de 2 minutos y fallan pruebas al azar. No hay término medio, que es lo que cabe esperar de un contenedor de base de datos saturado (la máquina virtual de Docker tiene 1,9 GB) y no de una prueba lenta.
- **Ninguna prueba falla siempre.** Las que más se repiten (`[iphone] vehicles.spec.ts:41` y `[android] customers.spec.ts:82`, 3 veces cada una) pasan en las otras 6 ejecuciones completas, y la segunda es de #2.
- Intenté comparar con `develop` (`acca2fc`) en un `git worktree` temporal (ya eliminado), pero `next dev` no arranca ahí con `node_modules` enlazado, así que no tengo esa referencia. La referencia es la revisión 006, que ya vio los mismos `statement timeout` en `search_customers` con la máquina cargada.

Si la CI (1 worker, 2 reintentos) muestra alguno de estos fallos, hay que volver a mirarlo.

## Criterios de aceptación

- [x] **Campos: matrícula, marca y modelo obligatorios; año opcional (1900 a año actual + 1); VIN opcional (17, sin I, O ni Q, en mayúsculas); último kilometraje opcional (entero ≥ 0). Cliente obligatorio.**
  - Zod: `src/lib/vehicles.ts:74-141`. El año máximo se calcula al validar (`:110-111`), no al cargar el módulo, con prueba (`vehicles.test.ts:228`).
  - BD: `not null` en `plate`, `make`, `model` y `customer_id`; `check` de longitud, año, VIN y kilometraje (`migración:12-34`). El VIN se normaliza en el servidor (`vehicles.ts:122-126`) y la BD solo admite mayúsculas.
  - El kilometraje admite separador de miles («123.456», «123 456») y rechaza decimales (`vehicles.ts:53-69`). El límite de 9.999.999 km es una decisión razonable que no estaba en el issue.
- [x] **Matrícula normalizada (D-26): se toleran minúsculas, espacios y guiones; se guarda en mayúsculas, solo letras y dígitos, de 2 a 12; sin exigir el formato español.**
  - `normalizePlate` + `isValidPlate` (`vehicles.ts:22-33`) y el `check` `^[A-Z0-9]{2,12}$` (`migración:16-17`). Probado en unitarias, en BD (`vehicles-isolation.db.spec.ts:196-203`: minúsculas, espacio, guion, Ñ y longitudes) y en e2e («1234 bcd» se guarda como «1234BCD»).
- [x] **Única por taller, impuesta en la BD, con error claro junto al campo.** `unique (workshop_id, plate)` (`migración:38`); el `23505` se traduce a un error en el campo «Matrícula» (`vehicles/actions.ts:84-92`). Probado en BD (repetida en el mismo taller falla, en otro taller se admite, `:261`) y en e2e, tanto en el alta («1234-BCD» contra «1234BCD») como en la edición.
- [x] **Cliente del mismo taller, impuesto en la BD.** Clave foránea compuesta `(customer_id, workshop_id)` → `customers (id, workshop_id)` (`migración:47-48`). Probado: el intruso no puede crear un vehículo en su taller con un cliente ajeno ni el dueño puede pasar su vehículo a un cliente ajeno (`23503`, `:106`); tampoco se puede mover el vehículo a otro taller, ni cambiando a la vez el cliente (`42501`, `:131`).
- [x] **Alta desde la ficha del cliente («Añadir vehículo») y la sección «Vehículos» lista sus vehículos.** `customers/[id]/page.tsx:98-145` y `customers/[id]/vehicles/new/page.tsx`. Con un cliente de otro taller se muestra «Cliente no encontrado» (e2e `vehicles.spec.ts:280`).
- [x] **Edición con la misma validación.** `vehicles/[id]/edit/page.tsx` usa el mismo `VehicleForm` y `vehicleSchema`. El e2e corrige una matrícula mal escrita, comprueba el duplicado y vacía un opcional (`vehicles.spec.ts:129`). La edición no permite cambiar de cliente (`toRow` no incluye `customer_id`), como pide el alcance.
- [x] **Búsqueda en Vehículos por matrícula completa o parcial (`?q=`), ignorando mayúsculas, espacios y guiones; cada resultado con matrícula, marca y modelo, y cliente.** `vehicles/page.tsx` y `search_vehicles` (`migración:115-130`). E2e: «1234 bcd», «34-b» (dos clientes distintos), URL compartida «m56», «%» sin resultados y vuelta a la lista completa (`vehicles.spec.ts:186`). BD: `:280`.
- [x] **Ficha del vehículo con sus datos, su cliente con enlace y «Historial de órdenes» vacío.** `vehicles/[id]/page.tsx`. Incluye el teléfono del cliente con `tel:`.
- [x] **Fuera de alcance respetado.** Sin borrado de vehículos, sin cambio de propietario, sin órdenes ni aviso de kilómetros, sin búsqueda al abrir una orden.

## Puntos que pedía evaluar el encargo

1. **`check` del año con `now()` (D-15).** Lo acepto.
   - Postgres solo prohíbe subconsultas y funciones de agregado en un `check`; admite funciones `stable` como `now()`. Lo que la documentación desaconseja es que una fila válida pueda dejar de serlo, porque entonces una restauración puede fallar. Aquí el límite superior solo crece (el `+ 1` se mueve hacia delante con el reloj), así que una fila válida al guardarse lo es siempre: `pg_dump`/restauración y `db:reset` (que parte de cero) no se ven afectados. El único caso raro sería restaurar en un servidor con el reloj atrasado más de un año.
   - Se usa el año UTC en la BD (`now() at time zone 'UTC'`) y en el servidor (`getUTCFullYear`), así que el formulario y la BD coinciden también en Nochevieja. La alternativa (un trigger) añade código sin ganar nada para esta regla.
2. **Refactor de clientes a código común (D-17, D-24).** Cumple, sin cambiar el comportamiento.
   - `stripSeparators` usa la misma expresión `/[\s.-]/g` que antes; `optionalText` y `readFormText` son el código movido tal cual; `readSearchQuery` y `searchQuerySchema` se mueven a `src/lib/search.ts` con sus pruebas idénticas (`search.test.ts`); `checkActionSession` devuelve los mismos dos mensajes; `SearchForm` reproduce el formulario de clientes (mismo `id`, `label`, `maxLength` 100 y `key`).
   - La búsqueda sin tildes de #13 vive en la BD y no se toca. `e2e/customers.spec.ts` y `e2e/customers-isolation.db.spec.ts` no cambian y pasan, incluida la prueba de tildes y ñ.
   - Está dentro del alcance: vehículos necesitaba esas mismas funciones, y copiarlas habría sido un fallo de D-17.
3. **Clave foránea compuesta y clientes con vehículos.** No rompe nada.
   - El `unique (id, workshop_id)` nuevo en `customers` no cambia qué filas se admiten (`id` ya es único).
   - La aplicación no borra clientes (no hay ningún `.delete()` en `src/`). Al borrar un taller se borran en cascada clientes y vehículos: lo ejercita cada `deleteTestUser` de las e2e con vehículos sembrados, y pasa (la comprobación `no action` se hace al final de la sentencia, cuando los vehículos ya se han borrado).
4. **Separadores y `strpos` en la búsqueda.** Correcto y seguro.
   - El término llega como parámetro de la función (no se concatena SQL), se normaliza en el servidor (`parsePlateSearch`) y otra vez en la BD, y si queda algo que no sea `[A-Z0-9]` no coincide nada. Con `strpos` no hay comodines que escapar. Probado con «%», «\_» y `1' or '1'='1` (`vehicles-isolation.db.spec.ts:306-309`) y en e2e con «%».
   - Sigue siendo `security invoker` con `search_path = ''`, y `anon` no puede ejecutarla (`42501`, `:180`).
5. **`submitForm` con 20 s en `e2e/vehicles.spec.ts:27-35`.** Es un margen razonable, no oculta errores: solo espera a que el botón deje de estar en «Guardando…», y después cada paso comprueba el resultado concreto (mensaje, URL, encabezado) con el tiempo normal. Ver la observación sobre su carrera.
6. **Fallos e2e sueltos.** Se reproducen con la máquina cargada pero no son consistentes ni propios de esta rama (ver arriba).

## Revisión del resto de directrices

- **Pruebas que deben existir (D-05 a D-07).** Todas las funciones nuevas de `src/lib/` tienen pruebas con casos límite: `normalizePlate`, `isValidPlate`, `normalizeVin`, `isValidVin`, `maxVehicleYear`, `parseMileage`, `vehicleSchema`, `readVehicleFormValues`, `parsePlateSearch`, `formatKilometres` (cero, no enteros, `NaN`), `stripSeparators`, `optionalText` y `readFormText`. Hay e2e de alta, edición y búsqueda. La prueba de aislamiento cubre leer, buscar, crear, modificar, borrar y el acceso anónimo.
- **Seguridad (D-08 a D-12).** Sin claves en el diff. RLS con las cuatro políticas limitadas al taller (`migración:57-108`), `revoke all ... from anon`. Las Server Actions comprueban la sesión antes de tocar datos (`vehicles/actions.ts:59`) y validan con Zod el id (`:32`, `:45`) y el formulario (`:64`). `src/lib/data/vehicles.ts`, `postgres-errors.ts` y `action-session.ts` llevan `import "server-only"`. A la interfaz solo llegan las columnas que muestra (`LIST_COLUMNS`, `DETAIL_COLUMNS`).
- **Datos (D-13 a D-15).** Migración nueva; ninguna anterior se toca. Pruebas solo contra Supabase local. Sin importes. Reglas impuestas en la BD (ver criterios).
- **Código (D-16 a D-19).** Sin `any`, `@ts-ignore`, `console.log` ni código comentado (los `as unknown as TablesInsert` de la prueba de BD están justificados para forzar nulos). Errores gestionados: `unstable_rethrow` para las redirecciones, mensajes en español para cada `reason`, y los errores de carga llegan a `error.tsx`. Nombres en inglés y textos en español.
- **Interfaz y móvil (D-20 a D-23).** La prueba de 360 px y 44 px recorre las seis pantallas nuevas o cambiadas, con textos muy largos y una matrícula de 12 caracteres. La lista de vehículos se ve en tarjetas hasta `lg` y en tabla en escritorio. Las listas (vehículos del taller y del cliente) tienen estado vacío (con y sin búsqueda), de carga (`Suspense`) y de error (`error.tsx`). El formulario usa `FormField` (con `<label>` y error junto al campo, `aria-invalid`) y `SubmitButton` (deshabilitado mientras envía).
- **Reglas de taller (D-26).** Normalizada, única por taller y buscable completa o parcial desde la lista. La búsqueda al abrir una orden va con #4.
- **Alcance y Git (D-24, D-25).** Nada fuera de alcance. `CHANGELOG.md` tiene cuatro entradas en «Añadido». Aún no hay commits (ver observaciones).

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Carrera en `submitForm`** (`e2e/vehicles.spec.ts:31-34`). Si la comprobación se ejecuta antes de que React pinte «Guardando…», `toHaveCount(0)` se cumple al instante y el margen de 20 s no se aplica; el paso siguiente espera solo 5 s. No oculta errores (las comprobaciones siguientes son concretas), pero el margen es menos eficaz de lo que parece. En la ejecución 6, `[escritorio] vehicles.spec.ts:41` falló probablemente por esto, esperando el mensaje de matrícula repetida (`:117-119`). Si se quiere que el margen sea real, se puede esperar primero a que aparezca «Guardando…» o comprobar el resultado esperado con `timeout: SERVER_ACTION_TIMEOUT`.
- **`toUpperCase` y caracteres especiales.** `normalizePlate("ß1")` da «SS1», que es una matrícula válida. Es un caso absurdo y sin riesgo (la BD solo admite `[A-Z0-9]`), pero si molesta se puede rechazar lo que no sea ASCII antes de pasar a mayúsculas (`toLocaleUpperCase` da el mismo resultado).
- **Rendimiento de la búsqueda.** `strpos` no usa índices. Con los vehículos de un taller no importa; si un día crece mucho, se puede añadir un índice `pg_trgm` sobre `plate`.
- **Borrado de clientes (futuro).** Cuando se implemente, un cliente con vehículos dará `23503`; habrá que traducirlo a un mensaje claro o decidir si se borran también sus vehículos.
- **Texto «Bastidor (VIN) (opcional)».** Correcto, pero con dos paréntesis seguidos se lee peor. Alternativa: «Bastidor o VIN (opcional)».
- **Rama `develop` local desactualizada.** `develop` local apunta a `18a3c1b`, mientras que `origin/develop` y `HEAD` están en `acca2fc`. No afecta a esta revisión (los cambios están sin commit), pero `git diff develop...HEAD` daría un resultado engañoso. Conviene hacer `git fetch` y actualizar `develop` antes del PR.
- **Antes del PR.** Los cambios siguen sin commits, con varios ficheros sin seguimiento (incluida la migración). Los hará el Orquestador con Conventional Commits (D-25), junto con este informe.
