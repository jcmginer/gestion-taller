# Revisión 016 · feature/4-ordenes · ronda 3

**Veredicto:** RECHAZADO

Ronda acotada al fallo de la CI del PR #23 (run 47226578159). En `[escritorio] e2e/work-orders.spec.ts:316`, `getByText('Cliente: Luis Pérez')` encontraba 2 elementos. Develop solo ha cambiado `e2e/work-orders.spec.ts` y no ha hecho commit. He revisado ese cambio con `git diff`.

## Pruebas automáticas

| Comprobación                                                   | Resultado                                                                                    |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| format:check                                                   | ✅                                                                                           |
| lint                                                           | ✅ (sin avisos, `--max-warnings=0`)                                                          |
| typecheck                                                      | ✅                                                                                           |
| test                                                           | ✅ (201 pruebas, 13 ficheros)                                                                |
| build                                                          | no ejecutado aparte: el modo `CI=1` usa el build de `build:e2e`                              |
| `playwright test e2e/work-orders.spec.ts` (normal) ×2          | ✅ 15/15 y ✅ 15/15                                                                          |
| `CI=1 playwright test e2e/work-orders.spec.ts` ×2              | ✅ 15/15 · ❌ 14 + **1 flaky** (`[iphone]`, falla en el 1.er intento y pasa en el reintento) |
| `CI=1 … -g "buscando el vehículo" --retries=0 --repeat-each=6` | ❌ **5 de 6 fallan en `[iphone]`**; escritorio y Android, 6/6                                |
| test:e2e (completo, modo normal)                               | ✅ (23 pruebas × 3 dispositivos + 43 de BD = 112)                                            |

D-13: todo se ha ejecutado contra Supabase local. Al terminar, `.next` no contiene el host de Supabase de producción (0 ficheros) y sí el local (`127.0.0.1:54321`). La copia temporal del spec que guardé en `$TMPDIR` está borrada.

## Evaluación del cambio

1. **Corrige la causa del fallo de la CI y no debilita la prueba.** `visibleText` (`e2e/work-orders.spec.ts:56-58`) es `getByText(...).filter({ visible: true })` y no lleva `.first()`, así que el modo estricto se mantiene: tiene que haber exactamente un elemento visible con ese texto. Si la app mostrara dos copias visibles, la prueba seguiría fallando. La que se descarta es la copia de la pantalla anterior que Next deja montada y oculta (`display: none`), que el usuario no ve. He reproducido en local el fallo original con la versión de `HEAD`: `strict mode violation: getByText('Cliente: Luis Pérez') resolved to 2 elements` en 2 de 6 repeticiones con `CI=1`. Con el cambio, ese error ya no ha aparecido en ninguna ejecución.
2. **Aserciones por texto en las e2e nuevas de #4.** Todos los `page.getByText(...)` con `toBeVisible` de `work-orders.spec.ts` usan ahora `visibleText`. Los demás `getByText` están acotados a una región o a una tarjeta que se buscan por rol (`data`, `linesRegion`, `list`, `results`, `history`, `pads`, `oil`), y `getByRole` ya descarta lo oculto. Los `toHaveCount(0)` de las líneas 472 y 485 se han dejado sin filtrar, y está bien: así son más estrictos.
3. **D-17.** En `e2e/support/` no hay ningún ayudante equivalente; hasta ahora se usaba `.filter({ visible: true })` directamente en cada spec. Un ayudante local al spec, junto a `field()`, cumple.

## Criterios de aceptación

No cambian respecto a la revisión 015: la app no se ha tocado y siguen cumpliéndose todos. Lo que bloquea es la fiabilidad de una prueba e2e (D-04).

## Fallos

1. **D-04** · `e2e/work-orders.spec.ts:310-315` (prueba «abre una orden desde «Órdenes» buscando el vehículo por matrícula», línea 286) · Con `CI=1`, que es como se ejecuta en la CI (build de producción con `next start`), el perfil `[iphone]` falla en la mayoría de los intentos:
   - **Qué falla.** `expect(getByText('No hay vehículos con una matrícula que contenga «zz».').visible()).toBeVisible()` da `element(s) not found`. El volcado de la página muestra el formulario de búsqueda con el cuadro **vacío** y sin resultados.
   - **Frecuencia.** 5 de 6 repeticiones sin reintentos, y 1 «flaky» en una pasada normal de `CI=1`.
   - **No lo introduce esta ronda.** La versión de `HEAD`, sin el cambio, falla igual en el mismo paso (3 de 6). Aun así bloquea: con 2 reintentos en la CI, cada ejecución tiene una probabilidad alta de acabar en rojo, y el cambio no deja la CI en verde, que es el objetivo de esta ronda.
   - **Causa probable** (no la he podido confirmar con la traza). Las pruebas de búsqueda de `customers.spec.ts` y `vehicles.spec.ts` esperan a que la lista haya cargado antes de escribir. Esta prueba escribe «zz» y pulsa Intro en cuanto ve el `h1`. El `h1` forma parte de la carcasa estática, y en ese momento el cuadro de búsqueda todavía es el _fallback_ de `<Suspense>` (`src/app/(app)/work-orders/new/page.tsx:28`). Cuando llega el formulario definitivo, sustituye al _fallback_ con un `input` nuevo y vacío, así que se pierde lo escrito o se envía una búsqueda vacía.
   - **Qué se espera.** Antes de escribir, la prueba debe esperar a que la página haya terminado de cargarse y sea interactiva, con una señal que de verdad dependa de ello. Después de enviar, debe comprobar la URL (`toHaveURL("/work-orders/new?q=zz")`), como hacen las demás búsquedas. El criterio para darlo por corregido: `CI=1 npx playwright test e2e/work-orders.spec.ts -g "buscando el vehículo" --retries=0 --repeat-each=6` pasa entero en los tres perfiles.

## Observaciones (no bloquean)

- **Las e2e anteriores tienen el mismo riesgo que causó el fallo de la CI** (fuera de alcance, no se tocan aquí). Usan `page.getByText(...)` con `toBeVisible()` sin acotar a una región ni filtrar por visibilidad:
  - `vehicles.spec.ts:39` («Cliente: Ana García»): es el mismo patrón exacto del fallo y el de más riesgo;
  - `vehicles.spec.ts`, líneas 43-45, 57, 61, 63, 66, 104, 142, 149, 184, 229 y 273;
  - `customers.spec.ts`, líneas 30, 37, 38, 48, 50, 52, 71, 72, 96, 109, 110 y 169;
  - `auth.spec.ts`, líneas 42 y 43.

  Conviene un issue aparte, con `visibleText` movido a `e2e/support/` para reutilizarlo (D-17).

- **`.first()` en la verificación de la lista.** En `e2e/work-orders.spec.ts:270` y `vehicles.spec.ts:160`, `.first()` acepta varias copias visibles del mismo texto. En la lista puede estar justificado (tarjeta y fila de la tabla), pero no detectaría un duplicado visible.
- **Posible efecto en la app.** Si la causa probable del fallo 1 se confirma, un usuario que empiece a escribir en «Nueva orden» antes de que termine la carga perdería lo escrito. Con una red rápida es poco probable. Basta con tenerlo en cuenta al corregir la prueba.
- Las observaciones de las revisiones 014 y 015 siguen vigentes.
