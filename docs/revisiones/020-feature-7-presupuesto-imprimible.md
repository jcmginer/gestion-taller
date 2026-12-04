# Revisión 020 · feature/7-presupuesto-imprimible · ronda 1

**Veredicto:** APROBADO

Ronda 1 del issue #7 («Presupuesto imprimible»), con los criterios del cuerpo y del comentario «Precisión de criterios», que confirmó el responsable. He revisado `git diff develop...HEAD`, que son 3 commits sin push: `ab566f7` (documentación de D-09, del Orquestador), `9ef8bff` y `b01fffc` (de Develop).

**Base de datos verificada.** He ejecutado `npm run db:reset` antes de las e2e y todas las migraciones se aplican desde cero. La única migración que cambia es nueva (`20261204091601_workshop_contact_details.sql`). No se ha editado ninguna migración aplicada.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío.

## Pruebas automáticas

| Comprobación                                        | Resultado                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| format:check                                        | ✅                                                                                                           |
| lint                                                | ✅ (sin avisos, `--max-warnings=0`)                                                                          |
| typecheck                                           | ✅                                                                                                           |
| test                                                | ✅ (297 pruebas, 16 ficheros)                                                                                |
| build                                               | ✅ (sin avisos; nueva ruta `/work-orders/[id]/print`)                                                        |
| test:e2e (tras `npm run db:reset`, `next dev`)      | ✅ 180/180: 41 × 3 dispositivos (escritorio, Android e iPhone) + 57 de aislamiento; ninguna inestable        |
| test:e2e con `CI=1` (build de producción, 1 worker) | ✅ 47/47 sin reintentos: `work-order-print`, `workshop-settings`, `work-orders` y `workshops-isolation.db`   |
| e2e nuevas de impresión                             | ✅ 5 pruebas × 3 dispositivos = 15 (`e2e/work-order-print.spec.ts`)                                          |
| e2e nueva de ajustes                                | ✅ 1 prueba × 3 dispositivos = 3 (`e2e/workshop-settings.spec.ts`)                                           |
| e2e de BD nuevas o ampliadas (talleres)             | ✅ `workshops-isolation.db.spec.ts:143` (7 valores no válidos nuevos) y `:218` (contacto opcional y aislado) |

## Puntos pedidos por el Orquestador

1. **Migración nueva (D-13 y D-15).** `20261204091601_workshop_contact_details.sql` solo hace `alter table … add column` de `address`, `phone` y `email`, todas anulables, cada una con su `check`. No toca `grant`, `revoke` ni políticas: `workshops` sigue sin política ni permiso de `delete` (el `revoke` y el `drop policy` de `20261204083720…` no cambian). Los `check` concuerdan con Zod:
   - Dirección: `char_length(btrim(address)) between 1 and 200`. Zod recorta, deja el vacío en `null` y limita a 200.
   - Teléfono: `^[6-9][0-9]{8}$`, que es el mismo `check` que `customers_phone_format`. Zod normaliza con `normalizeSpanishPhone`, la misma función que usan los clientes.
   - Email: `<= 254` y la misma expresión que `customers_email_format`. Zod usa `z.email().max(254)`, que es más estricto.

   La e2e de BD comprueba los rechazos con `23514`: dirección en blanco y de 201 caracteres, teléfono sin normalizar o con `+34`, email sin dominio y de más de 254. También comprueba que otro usuario no lee ni cambia estos datos y que se pueden vaciar.

2. **Refactor de `src/lib/customers.ts`.** No cambia el comportamiento de los clientes:
   - `customerSchema.phone` sigue siendo obligatorio, con el mismo mensaje de vacío. El `transform` ahora es `toSpanishPhone`, con el mismo mensaje y la misma normalización.
   - `email` es `optionalEmailSchema()`, la misma cadena `optionalText().pipe(z.email(...).max(254).nullable())` que había.
   - `CUSTOMER_EMAIL_MAX_LENGTH` pasa a `EMAIL_MAX_LENGTH` y no queda ninguna referencia al nombre antiguo.

   Las pruebas unitarias de clientes pasan sin cambios, igual que las e2e de clientes.

3. **`updateWorkshopHourlyRate` sustituida por `updateWorkshopSettings`.**
   - Guarda los cuatro campos que llegan ya validados por `workshopSettingsSchema`, con la misma comprobación de sesión (`checkActionSession` en la acción y `getCurrentWorkshopId → requireUser` en datos) y el mismo mapeo de errores `invalid`/`failed`.
   - El mensaje genérico de `invalid` pasa a «Algún dato no es válido…». Es correcto porque ahora el formulario tiene más campos.
   - Las e2e del precio por hora (`work-orders.spec.ts:375-390` y las que usan el precio por defecto en líneas) siguen pasando.
   - Ojo: al guardar se envían siempre los cuatro campos. Esto no es un problema, porque el formulario siempre los lleva y se repintan con lo guardado.

4. **Título y validez.** `src/lib/work-order-document.ts` pone «Presupuesto» si la orden está presupuestada, aceptada o rechazada, y «Orden de reparación» si está en taller, lista o entregada. El texto «Válido 30 días desde la fecha del presupuesto» sale solo en los presupuestos. Tiene pruebas unitarias que cubren todos los estados, la exhaustividad frente a `WORK_ORDER_STATUSES` y un estado desconocido (`RangeError`). La e2e comprueba presupuestada, rechazada, en taller y entregada.

5. **IVA desglosado (D-27).** `WorkOrderTotalsSummary` es la misma sección de la ficha, extraída a `src/components/work-order-totals.tsx` sin duplicarla. Muestra base imponible, IVA (21 %) y total con `totalsOf` y `calculateTotals`, en céntimos. La e2e comprueba 81,25 € + 17,06 € = 98,31 €, y 0,00 € en una orden sin líneas.

6. **`@media print`.**
   - La cabecera (`banner`), la navegación (también `AppNavFallback`, que comparte `NavMarkup`) y la barra con «Volver a la orden» e «Imprimir / Guardar PDF» llevan `print:hidden`.
   - La e2e emula `print` y comprueba que no queda ningún `a:visible, button:visible` y que se ven las 6 columnas.
   - `@page { size: A4 portrait; margin: 15mm; }` está en `globals.css`.
   - Las filas llevan `break-inside-avoid` y los totales también.

7. **Móvil (D-20 y D-21).**
   - A 360 px, la tabla oculta el tipo, la referencia, la cantidad y el precio, y los repite bajo la descripción.
   - `/work-orders/[id]/print` y `/settings` están en el recorrido de `expectFitsAndTouchable` (`work-orders.spec.ts:561-577`), con nombre de taller, dirección y email muy largos, y pasan en los tres perfiles.
   - El botón de impresión usa `buttonClasses` (`min-h-11 min-w-11`), y además se mide en `work-order-print.spec.ts`.

8. **Aislamiento (D-07) y datos necesarios (D-12).**
   - `getPrintableWorkOrder` (`src/lib/data/work-orders.ts`, con `server-only`) llama a `requireUser()`, valida el id con `workOrderIdSchema` y pide solo `PRINT_COLUMNS`, es decir, los campos que salen en el documento.
   - Una orden de otro taller o un id no válido llevan a `notFound()` («Orden no encontrada»). La e2e lo comprueba sin que se filtre ningún dato ajeno: cliente, avería, nombre ni dirección del otro taller.
   - Toda la página es un componente de servidor. El único componente de cliente es `PrintButton`, que no recibe datos.

9. **Decisiones de Develop fuera del encargo:**
   - **La ruta sigue dentro del layout `(app)`, con `print:hidden`.** Así conserva la sesión, la navegación en pantalla y la frontera de error de `(app)/error.tsx`. La e2e demuestra que al imprimir no aparece nada de la app. Me parece correcto.
   - **La fecha del documento es la de alta de la orden.** El criterio pide «fecha (hora de España)», y `formatDate` usa `Europe/Madrid`. Para el presupuesto es la fecha correcta, porque la orden nace presupuestada y la validez cuenta desde ahí. Para la orden de reparación, ver Observaciones.
   - **Título de pestaña fijo «Imprimir orden».** No incumple ninguna directriz. Ver Observaciones.
   - **El nombre y el CIF del taller no se pueden editar en Ajustes.** El criterio solo pedía hacer editables la dirección, el teléfono y el email, así que no es un fallo de D-24. Pero tiene consecuencias para el producto: ver Observaciones.
   - **Orden de las líneas con `created_at` igual.** Ya ocurría antes: `sortLines` solo extrae el orden que ya existía (`created_at`, y luego `id`) para reutilizarlo. No es un fallo de esta tarea.

## Revisión por directrices

- **D-01 a D-04.** Pasan todas, como se ve en la tabla.
- **D-05.** Las funciones nuevas de `src/lib/` tienen pruebas con casos límite:
  - `workOrderDocumentKind`, `workOrderDocumentTitle` y `workOrderDocumentValidity`.
  - `formatLineQuantity`, con 0, miles y no enteros.
  - `workshopSettingsSchema`, con vacíos o espacios, el límite de 200 y 201 caracteres, teléfonos y emails válidos y no válidos, email demasiado largo y valores que no son texto.
  - `readWorkshopSettingsFormValues`, con `Blob` y recorte a máximo + 1.

  `optionalSpanishPhoneSchema` y `optionalEmailSchema` se prueban a través del esquema del taller. Su versión obligatoria y la del cliente, a través de `customerSchema`.

- **D-06.** Hay dos flujos nuevos y los dos tienen e2e en los tres perfiles:
  - Ajustes de contacto: errores junto a cada campo, se conserva lo escrito, guardado normalizado, recarga y vaciado.
  - Impresión: desde la ficha, contenido completo, `window.print()` llamado una vez, emulación de `print` y vuelta a `screen`.
- **D-07.** No hay tablas nuevas. Las columnas nuevas de `workshops` tienen su prueba de aislamiento (`:218`), y la vista de impresión tiene la suya (e2e).
- **D-08.** No hay secretos. Las pruebas usan `example.com` y NIF/CIF de prueba.
- **D-09.** No cambia ninguna política. El matiz que añade `ab566f7` describe con exactitud lo que ya hacía `20261204083720_workshops_cannot_be_deleted.sql`: sin política ni permiso de `delete` en `workshops`. Es correcto como documentación.
- **D-10.** La acción de ajustes comprueba la sesión antes de validar y guardar. La página de impresión y `getPrintableWorkOrder` llaman a `requireUser()`.
- **D-11.** Dirección, teléfono y email se validan con Zod en el servidor. El id de la orden también, con `workOrderIdSchema`.
- **D-12.** `server-only` está en los dos módulos de datos. La consulta de impresión es mínima, y al cliente no llega nada salvo el HTML.
- **D-13 y D-15.** Hay una migración nueva con `check` en las tres columnas.
- **D-14.** Los importes van en céntimos enteros (`formatEuros` sobre `amountCents` y `totals`).
- **D-16.** Sin `any`, `@ts-ignore`, `console.log`, `.skip`, `.only` ni código comentado.
- **D-17.** Se reutilizan cosas que ya existían:
  - Los totales pasan a un componente compartido.
  - `formatLineQuantity` sustituye el formateo de cantidad que había en la ficha.
  - `sortLines` sirve para la ficha y la impresión.
  - El teléfono y el email del taller usan los esquemas de clientes.
  - `buttonClasses`, `BackLink`, `TextAreaField` y `FormField` se reutilizan.

  `InlineData` no duplica `DataItem`: pone la etiqueta y el valor en la misma línea, que es el formato de documento.

- **D-18.** Si la consulta falla, lanza un error con mensaje en español que recoge `(app)/error.tsx`. El guardado de ajustes devuelve un mensaje claro y no hay promesas sueltas.
- **D-19.** Los nombres del código están en inglés y los textos en español, sin faltas.
- **D-20 y D-21.** Pasan a 360 px con 44 px, como se ve arriba.
- **D-22.** No hay listas nuevas. La vista tiene su estado de carga («Cargando documento…», `role="status"`) y el aviso «Sin líneas».
- **D-23.** Los campos nuevos tienen `<label>` (`FormField`, `TextAreaField`) y están agrupados en `<fieldset>` con `<legend>`. Los errores van junto al campo, con `aria-invalid`, y `SubmitButton` se deshabilita mientras se envía.
- **D-24.** Se cumplen todos los criterios. No hay envío por email, PDF en servidor, logotipo, firma, validez configurable ni facturas.
- **D-25.** `feat: dirección, teléfono y email del taller en los ajustes` y `feat: presupuesto y orden de reparación imprimibles` siguen Conventional Commits en español, con autor `jcmginer` y sin menciones a IA. Hay dos entradas nuevas en «Añadido» del `CHANGELOG.md`.
- **D-26 a D-33.** No se ven afectadas: no hay cambios de estado, numeración ni edición de órdenes.

## Criterios de aceptación

- [x] Migración nueva con dirección (≤ 200), teléfono (validado y normalizado como el de clientes) y email opcionales, con `check` en la base de datos además de Zod.
- [x] Se editan en «Ajustes del taller» con un formulario accesible y tienen e2e del flujo.
- [x] Ruta `/work-orders/[id]/print`, a la que se llega desde la ficha. El botón «Imprimir / Guardar PDF» llama a `window.print()` y mide ≥ 44 px.
- [x] Se imprime en todos los estados: «Presupuesto» si está presupuestada, aceptada o rechazada, y «Orden de reparación» si está en taller, lista o entregada.
- [x] El documento lleva:
  - los datos del taller (nombre, CIF, dirección, teléfono y email, solo los que están rellenos);
  - el número `OR-AAAA-NNNN` y la fecha en hora de España;
  - el cliente (nombre, NIF si lo tiene y teléfono);
  - el vehículo (matrícula, marca, modelo y km de la orden);
  - la avería;
  - las líneas (tipo, descripción, referencia, cantidad u horas, precio unitario e importe sin IVA);
  - la base imponible, el IVA (21 %) y el total, calculados con `src/lib/work-orders.ts`.
- [x] «Válido 30 días desde la fecha del presupuesto» sale solo en el presupuesto y no se puede configurar.
- [x] Sin líneas, el documento sale con el aviso «Sin líneas» y los totales a 0.
- [x] `@media print`: sin navegación, cabecera, botones ni enlaces; A4 vertical con márgenes de 15 mm; las filas de la tabla con `break-inside-avoid`.
- [x] En el móvil, la pantalla se ve sin scroll horizontal (360 px).
- [x] Datos con RLS y solo los campos necesarios. La orden de otro taller da «no encontrada».
- [x] Pruebas unitarias del título según el estado y de la validación de los datos del taller.
- [x] Pruebas e2e en los tres perfiles: ajustes; presupuesto y orden de reparación, con título, validez, datos, líneas y totales; el botón; la emulación de `print`; y el aislamiento.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **El nombre y el CIF del taller no se pueden editar.** Hoy un taller real imprimiría sus presupuestos como «Mi taller» y sin CIF, porque no hay ninguna pantalla para cambiarlos. Encaja con el criterio, que solo pedía dirección, teléfono y email, pero conviene que el responsable decida si abrir un issue para editarlos en Ajustes antes de usar el presupuesto con clientes.
- **Fecha de la orden de reparación.** Sale la fecha de alta de la orden, no la de entrada en el taller, que está en `work_order_status_changes`. Es coherente con el criterio («fecha»), pero el responsable puede preferir la de entrada para la orden de reparación.
- **Título de la pestaña fijo («Imprimir orden»).** Al guardar en PDF, el navegador propone ese nombre de fichero, sin el número de orden. Un `generateMetadata` con el código («Presupuesto OR-2026-0001») mejoraría el nombre del PDF, a cambio de una consulta más (cacheable).
- **Filas sin cortar.** `break-inside-avoid` en `<tr>` lo respeta Chromium (fragmentación de tablas de LayoutNG); en otros navegadores no lo he comprobado. No hay prueba automática de la paginación, que con Playwright solo se podría hacer generando un PDF. Lo he revisado en el código, no en papel.
- **`@page` global.** El tamaño A4 y los márgenes se aplican al imprimir cualquier pantalla de la app, no solo el documento. Es inofensivo, pero conviene saberlo si algún día se imprime otra vista.
- **«Imprimir / Guardar PDF» en la ficha es un enlace que lleva a la vista, y en la vista es un botón que llama a `window.print()`.** El texto es el mismo en los dos. Encaja con el criterio («ruta accesible desde la ficha con un botón… que llama a `window.print()`»). Si se quisiera distinguirlos, el de la ficha podría decir «Ver para imprimir».
- **Una orden rechazada sale como «Presupuesto» y con validez de 30 días.** Lo pide el criterio, pero en un presupuesto rechazado la validez puede confundir. Es decisión de producto.
- **Orden de las líneas con `created_at` igual.** El desempate es por `id` (uuid), así que es estable pero arbitrario. Ya ocurría antes de esta tarea.
