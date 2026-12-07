# Revisión 015 · feature/4-ordenes · ronda 2

**Veredicto:** APROBADO

## Pruebas automáticas

Revisados los cambios sin commit sobre `develop` (`db94304`). Desde la ronda 1 solo han cambiado `e2e/work-orders-isolation.db.spec.ts`, `src/lib/work-orders.ts` y `src/lib/work-orders.test.ts`. Antes de las e2e hice `npm run db:reset` en Supabase local (se aplicaron todas las migraciones, incluidas las dos nuevas). Generé los tipos en un fichero temporal de `$TMPDIR` (sin usar `db:types`): una vez formateados, son idénticos a `src/lib/supabase/types.ts`, que **no he tocado** (comprobado con `cmp` contra una copia previa). Las copias temporales están borradas.

| Comprobación | Resultado                                                                       |
| ------------ | ------------------------------------------------------------------------------- |
| format:check | ✅                                                                              |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                  |
| typecheck    | ✅                                                                              |
| test         | ✅ (201 pruebas, 13 ficheros)                                                   |
| build        | ✅                                                                              |
| test:e2e     | ✅ (23 pruebas × 3 dispositivos + 43 de BD = 112, a la primera, sin reintentos) |

## Criterios de aceptación

- [x] Tablas `work_orders` y `work_order_lines` con RLS y políticas para `select`, `insert`, `update` y `delete` limitadas al taller; claves foráneas compuestas y borrado de líneas en cascada.
- [x] Alta desde la ficha del vehículo y desde «Órdenes» buscando por matrícula completa o parcial. Descripción obligatoria y kilómetros enteros ≥ 0; nace «presupuestada».
- [x] D-30: aviso junto al campo con el último kilometraje y casilla de confirmación; la BD lo impide sin ella (`GT001`); el alta actualiza el último kilometraje del vehículo.
- [x] D-33: `OR-AAAA-NNNN` por taller y año de España, asignado por la BD, seguro ante altas simultáneas y sin reutilizar números.
- [x] Líneas de mano de obra y recambio, horas y cantidades en centésimas enteras (> 0, hasta 2 decimales, coma o punto), impuesto también en la BD; añadir, editar y borrar.
- [x] «Ajustes del taller» con el precio por hora opcional, propuesto en las líneas de mano de obra.
- [x] Base, IVA 21 % y total con enteros en `src/lib/work-orders.ts`, con pruebas de cero, decimales y medio céntimo; mostrados en la ficha (D-27).
- [x] Lista de órdenes, ficha de la orden e historial del vehículo, con estados vacío, de carga y de error.
- [x] D-07 completo para `work_order_counters` (corregido en esta ronda, ver abajo).

## Comprobación del fallo de la ronda 1

1. **D-07 · `work_order_counters` (corregido).** `e2e/work-orders-isolation.db.spec.ts:308-337` cubre ahora las cuatro operaciones: leer, modificar, crear y borrar. El `delete()` se intenta con la sesión del propietario y con la del otro taller (líneas 323-331); ambos fallan con `42501`. Después se crea otra orden y se comprueba que los números son `[1, 2]`, es decir, que el contador no se ha reiniciado. La prueba detectaría una regresión: si una migración futura concediera `delete` a la tabla, no habría error y la aserción de `42501` fallaría. Cada prueba parte de datos nuevos (`beforeEach`), así que el `[1, 2]` no depende del orden de ejecución.

## Eliminación de `isMileageBelowPrevious`

- No quedan referencias en `src/`, `e2e/` ni en la documentación. Lint y typecheck pasan, sin imports sobrantes. Las pruebas unitarias bajan de 202 a 201: solo se ha quitado la prueba de la función eliminada. No se ha desactivado ni marcado como `skip` ninguna otra (D-02).
- **D-05:** ya no hay función en `src/lib/` sin pruebas por este cambio. Todas las exportadas con lógica de `src/lib/work-orders.ts` siguen probadas en `src/lib/work-orders.test.ts`.
- **D-30 sigue cubierto de principio a fin.** La comparación la decide solo el trigger `check_work_order_mileage`, y `createWorkOrder` (`src/lib/data/work-orders.ts`) traduce el error `GT001` en el aviso junto al campo (`src/app/(app)/work-orders/actions.ts`). Lo prueban la e2e `e2e/work-orders.spec.ts:62` (aviso con «120.000 km», casilla sin marcar, confirmación y alta) y la prueba de BD `e2e/work-orders-isolation.db.spec.ts:397`, ambas en verde.

## Revisión completa de la rama

He vuelto a revisar la rama contra todas las directrices. Lo que no ha cambiado desde la ronda 1 sigue cumpliendo lo que recoge la revisión 014:

- seguridad (D-08 a D-12): sesión en cada Server Action, Zod en el servidor, `server-only` en la capa de datos, RLS y permisos;
- datos (D-13 a D-15): migraciones nuevas sin editar las aplicadas, céntimos y centésimas enteros, `check` en la BD;
- código (D-16 a D-19): sin `any`, `@ts-ignore`, `console.log`, `.only` ni `.skip`;
- interfaz (D-20 a D-23): 360 px, 44 × 44 px, estados de lista y formularios accesibles;
- reglas de taller (D-26, D-27, D-30, D-31, D-33);
- alcance y `CHANGELOG.md` (D-24, D-25).

Los commits (D-25) los hará el Orquestador al cerrar.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- Siguen vigentes las observaciones de la revisión 014:
  - `work_order_counters` sin políticas (RLS que lo deniega todo);
  - la frontera de año sin prueba automática, porque depende de `now()`;
  - `formatHundredths` con coma flotante, solo para mostrar;
  - «12.500» se lee como precio con separador de miles;
  - un desbordamiento teórico en `calculateTotals`;
  - la lista de órdenes trae todas las líneas;
  - el kilometraje se puede bajar desde la edición del vehículo (#3);
  - el permiso `update (description)` no tiene interfaz.
- El año del número de orden lo comprobé a mano en la ronda 1. En esta ronda no ha cambiado la migración, así que no lo he repetido.
