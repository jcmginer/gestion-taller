# Revisión 014 · feature/4-ordenes · ronda 1

**Veredicto:** RECHAZADO

## Pruebas automáticas

Revisados los cambios sin commit sobre `develop` (`db94304`): 14 ficheros modificados y 25 nuevos. Antes de las pruebas hice `npm run db:reset` en Supabase local (se aplicaron las 6 migraciones, incluidas las dos nuevas). Al regenerar los tipos con `npm run db:types` para compararlos se sobrescribió `src/lib/supabase/types.ts`; lo restauré enseguida a la versión de Develop (mismo diff de 157 líneas) y comprobé que los tipos generados, una vez formateados, son idénticos a los suyos.

| Comprobación | Resultado                                                                       |
| ------------ | ------------------------------------------------------------------------------- |
| format:check | ✅                                                                              |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                  |
| typecheck    | ✅                                                                              |
| test         | ✅ (202 pruebas, 13 ficheros)                                                   |
| build        | ✅                                                                              |
| test:e2e     | ✅ (23 pruebas × 3 dispositivos + 43 de BD = 112, a la primera, sin reintentos) |

## Criterios de aceptación

- [x] Tablas `work_orders` y `work_order_lines` con RLS y políticas para `select`, `insert`, `update` y `delete` limitadas al taller. Claves foráneas compuestas (vehículo + taller, orden + taller) y borrado de líneas en cascada.
- [x] Alta desde un vehículo («Nueva orden» en la ficha) y desde «Órdenes» buscando por matrícula completa o parcial (reutiliza `listVehicles` y `SearchForm`). Descripción obligatoria y kilómetros enteros ≥ 0; nace «presupuestada».
- [x] D-30: si los kilómetros son menos que los últimos, la acción avisa junto al campo con el último kilometraje y aparece una casilla. Sin la casilla, la BD lo rechaza (`GT001`) también insertando directamente en la tabla. El trigger bloquea la fila del vehículo (`for update`) y el `after insert` actualiza `last_mileage_km` en la misma transacción; un alta rechazada no cambia el vehículo ni el contador (probado).
- [x] D-33: `OR-AAAA-NNNN` por taller y año, asignado por la BD (lo que se envía se ignora), único por `(workshop_id, year, number)`. 10 altas simultáneas dan 2..11 sin huecos; borrar la última orden no libera su número; un alta fallida no consume número; otro taller tiene su propia serie. Año de `Europe/Madrid`: lo he comprobado a mano en la BD local (`2026-12-31 22:59:59+00` → 2026, `23:00:00+00` → 2027).
- [x] Líneas de mano de obra (horas × precio/hora) o recambio (cantidad × precio, referencia opcional, prohibida en mano de obra por `check`). Horas y cantidades en centésimas enteras (1..999.999), con coma o punto, máximo 2 decimales y > 0, con error claro junto al campo; la BD impone lo mismo. Se añaden, editan y borran. El precio por hora del taller se propone en mano de obra y se puede cambiar.
- [x] «Ajustes del taller» con el único campo de precio por hora (opcional, en céntimos), enlazado desde el panel.
- [x] Base, IVA 21 % y total en `src/lib/work-orders.ts` con enteros: redondeo half-up por línea, IVA una vez sobre la base. Pruebas unitarias con cero, decimales, medio céntimo exacto, por debajo de medio céntimo y máximos. Se muestran en la ficha (D-27).
- [x] Prueba e2e: crear orden con varias líneas (mano de obra, recambio, otra mano de obra), editar, borrar y comprobar base, IVA y total en cada paso, en la lista y en el historial del vehículo.
- [x] Lista de órdenes (número, matrícula, cliente, estado, total; tarjetas en móvil, tabla en escritorio), ficha de la orden e historial en la ficha del vehículo, con estados vacío, de carga (`Suspense`) y de error (`(app)/error.tsx`).
- [ ] D-07 completo para la tabla nueva `work_order_counters`: falta probar que no se puede borrar (ver fallo 1).

## Revisión de los puntos pedidos

1. **Trigger `security definer` del contador.** `search_path = ''` y nombres cualificados; dueño `postgres`; `execute` revocado (`has_function_privilege('authenticated', …)` = falso). Solo escribe en el contador de `new.workshop_id`: si alguien inserta una orden con el taller de otro, los triggers `before` corren, pero la política `with check` falla y la transacción deshace también el contador (la prueba lo comprueba: el propietario sigue en 1, 2). No hay forma de elevar privilegios: no ejecuta SQL dinámico ni devuelve datos del contador. La tabla de contadores tiene RLS sin políticas y `revoke all` para `anon` y `authenticated`; no tiene ningún permiso concedido (consultado en `information_schema`). He comprobado a mano, como `authenticated` y dentro de una transacción deshecha, que `delete from public.work_order_counters` falla con «permission denied», pero no hay prueba automática de ello.
2. **D-33.** Correcto (ver criterios). La concurrencia descansa en el bloqueo de fila del `on conflict do update`; el orden de bloqueos (vehículo y después contador) es siempre el mismo, sin riesgo de interbloqueo.
3. **D-30.** Correcto en interfaz y BD. Si se marca la casilla con kilómetros que no son menores, la BD la guarda como `false` (probado).
4. **D-14, D-27, D-31.** Ni `float` ni `numeric` con decimales para dinero o cantidades en SQL; en TypeScript, `parseHundredths` construye el valor desde el texto con enteros y `divideRoundingHalfUp` usa cociente y resto exactos. Ver observación sobre `formatHundredths`.
5. **`default_hourly_rate_cents`.** Coherente con «campo del taller, opcional»: se quita `not null` y el valor por defecto y se añade un máximo igual al de las líneas. `drop not null`/`drop default` no tocan los datos: lo he reproducido en una tabla temporal (los valores 4500 y 6000 se conservan). Lo único que cambia de #1 es que los talleres nuevos nacen sin precio, y el panel muestra «Sin indicar»; está en `CHANGELOG.md` («Cambiado»). Ninguna prueba de #1 dependía de los 45 €.
6. **Alcance (D-24).** Mover `submitForm` a `e2e/support/test.ts` evita duplicarlo en la nueva prueba (D-17) y corrige la carrera de la revisión 010; no coincide con nada de #15 (que trata del botón «Reintentar» y de `maxLength`). La política y el permiso de borrado de órdenes los exige D-09 y no hay interfaz de borrado. No se adelanta nada de #5 (estado bloqueado por permiso de columna), #6 (el panel solo enseña el precio por hora y el enlace a ajustes) ni #7.
7. **Interfaz.** La prueba de 360 px recorre 12 pantallas y el aviso de kilómetros con datos al máximo: sin scroll horizontal y todos los controles de 44 × 44 px; la casilla mide 24 px y su etiqueta, 44 px de alto. Cada campo tiene su `<label>`, los errores van junto al campo con `aria-invalid` y los botones se deshabilitan mientras se envía (`SubmitButton`).

## Fallos

1. **D-07** · `e2e/work-orders-isolation.db.spec.ts:308-322` · La prueba «el contador de números no se puede leer ni tocar» comprueba leer, modificar y crear en `work_order_counters`, pero no borrar. D-07 exige que la prueba de aislamiento de toda tabla nueva cubra las cuatro operaciones, y borrar es justo la que permitiría reiniciar la numeración y reutilizar números (D-33). Hoy la BD lo impide (lo he comprobado a mano), pero no hay ninguna prueba que lo detecte si una migración futura concede permisos a la tabla. Se espera, en esa misma prueba, un `delete()` con la sesión del propietario (y otro con la del otro taller) que falle con `42501`, y comprobar después que el siguiente número no se repite.

## Observaciones (no bloquean)

- **D-09 y `work_order_counters`:** tiene RLS pero ninguna política. No la considero una tabla de negocio (es interna y nadie salvo el trigger accede), y denegar todo es más estricto que lo que pide D-09. Lo dejo anotado por si el responsable prefiere decirlo de forma expresa en la directriz o en una decisión.
- **Prueba automática de la frontera de año:** `supabase/migrations/20261203225306_create_work_orders.sql:160` usa `now()` dentro del trigger y no se puede probar sin cambiar la hora. Lo he comprobado a mano, pero si se extrae el cálculo a una función inmutable (`work_order_year(timestamptz)`) se podría probar el 31 de diciembre a las 23:00 UTC desde las pruebas de BD.
- **Código sin usar:** `isMileageBelowPrevious` (`src/lib/work-orders.ts:171`) tiene pruebas, pero ninguna pantalla ni acción la usa (el aviso llega de la BD). O se usa para avisar antes de enviar, o sobra.
- **`formatHundredths`** (`src/lib/format.ts:54`) divide entre 100 con coma flotante, solo para mostrar horas y cantidades (no dinero); con `maximumFractionDigits: 2` el resultado es correcto en todo el rango admitido, igual que hace `formatEuros`. Si se quiere «nada de coma flotante en ningún punto», se podría construir el texto con `hundredthsToInput`.
- **Precio con punto:** con separador de miles admitido, «12.500» se lee como 12.500 € y «12.50» como 12,50 €. Es la convención española y está probado, pero un precio mal escrito puede salir mil veces mayor; la ficha lo muestra con formato, así que se ve enseguida.
- **Desbordamiento extremo:** `calculateTotals` (`src/lib/work-orders.ts:109`) lanzaría `RangeError` con unas 430 líneas al máximo (9.999,99 × 999.999,99 €). No es realista; si ocurriera, el usuario vería la pantalla de error.
- **Rendimiento:** la lista de órdenes (`src/lib/data/work-orders.ts:82`) trae todas las líneas de todas las órdenes para calcular los totales. Bien para v0.1; con muchas órdenes hará falta paginar o una vista con el total.
- **Kilometraje desde la edición del vehículo (#3):** el formulario del vehículo puede seguir bajando `last_mileage_km` sin confirmación. D-30 habla de órdenes, así que no es un fallo de #4, pero conviene tenerlo en cuenta en #5 o en un issue propio.
- **Permiso `update (description)`** en `work_orders` sin interfaz para editar la descripción: inofensivo y necesario para la política de `update` de D-09.
