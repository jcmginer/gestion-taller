# Revisión 022 · feature/7-presupuesto-imprimible · ronda 3

**Veredicto:** APROBADO

Ronda 3 del issue #7. Criterios: cuerpo del issue, «Precisión de criterios» y «Ampliación de criterios». He revisado de nuevo toda la rama (`git diff develop...HEAD`), no solo el fallo de la ronda 2. Desde la ronda 2 hay un commit nuevo de Develop, sin push: `54c8a61` (`fix: la base de datos valida el control del CIF/NIF del taller`).

**Base de datos verificada.** He ejecutado `npm run db:reset` antes de las e2e y las 10 migraciones se aplican desde cero, incluida la nueva `20261204104923_workshop_tax_id_valid.sql`. No se ha editado ninguna migración existente.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío.

## Pruebas automáticas

| Comprobación                                        | Resultado                                                                                                        |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| format:check                                        | ✅                                                                                                               |
| lint                                                | ✅ (sin avisos, `--max-warnings=0`)                                                                              |
| typecheck                                           | ✅                                                                                                               |
| test                                                | ✅ (305 pruebas, 16 ficheros)                                                                                    |
| build                                               | ✅ (sin avisos; `/work-orders/[id]/print` en la lista de rutas)                                                  |
| test:e2e (tras `npm run db:reset`, `next dev`)      | ✅ 183/183: 42 × 3 dispositivos (escritorio, Android e iPhone) + 57 de aislamiento; ninguna inestable            |
| test:e2e con `CI=1` (build de producción, 1 worker) | ✅ 32/32 sin reintentos: `work-order-print` (5 × 3), `workshop-settings` (2 × 3) y `workshops-isolation.db` (11) |

## Corrección del fallo de la ronda 2 (D-15)

- **Migración nueva** `supabase/migrations/20261204104923_workshop_tax_id_valid.sql`. Quita `workshops_tax_id_format` y añade `workshops_tax_id_valid check (public.is_valid_spanish_tax_id(tax_id))`, la misma regla que `customers_tax_id_valid`.
  - `is_valid_spanish_tax_id` es `immutable`, con `search_path = ''`, y devuelve `null` con `null`. Así, el CIF vacío se sigue aceptando.
  - La función ya exige el formato normalizado (DNI, NIE o CIF de 9 caracteres en mayúsculas). Por eso sustituir la restricción antigua no relaja nada: todo lo que acepta la nueva cumplía también la antigua.
  - El comentario de la migración incluye la consulta para comprobar en producción, antes de aplicarla, que ningún taller la incumple.
- **Prueba de BD** (`e2e/workshops-isolation.db.spec.ts:143`):
  - rechaza con `23514` un CIF con dígito de control erróneo (`B12345675`) y un NIF con letra errónea (`12345678A`), además del formato no válido (`b-1234567`);
  - acepta un CIF (`B12345674`), un NIF (`12345678Z`) y un NIE (`X1234567L`) válidos, y también vaciarlo (`null`), comprobando lo que queda guardado.
- **`maxLength` del campo CIF** en Ajustes (`settings-form.tsx:51`): ahora usa `WORKSHOP_TAX_ID_INPUT_MAX_LENGTH`, como recomendaba la observación de la ronda 2.

## Revisión por directrices

- **D-01 a D-04.** Pasan todas, como se ve en la tabla.
- **D-05.** Las funciones nuevas de `src/lib/` tienen pruebas con sus casos límite:
  - `workOrderDocumentKind`, `workOrderDocumentTitle`, `workOrderDocumentValidity`, `workOrderDocumentMark` y `showsWorkshopEntryDate`, con todos los estados (también un estado desconocido en `workOrderDocumentKind`);
  - `formatLineQuantity`, con cero y con un valor no entero;
  - `workshopSettingsSchema` y `readWorkshopSettingsFormValues`, con vacíos, límites de longitud y valores no válidos.

  Los esquemas extraídos (`optionalTaxIdSchema`, `optionalSpanishPhoneSchema`, `optionalEmailSchema`) se prueban a través de `customerSchema` y de `workshopSettingsSchema`.

- **D-06.** Los flujos nuevos tienen e2e de principio a fin en los tres perfiles: ajustes (contacto, nombre y CIF, con errores y guardado normalizado) e impresión (presupuesto, orden de reparación, rechazado, sin líneas, emulación de `print`).
- **D-07.** No hay tablas nuevas. El aislamiento de la vista de impresión entre talleres tiene su e2e, y los datos de contacto del taller tienen su prueba de BD.
- **D-08.** No hay secretos.
- **D-09.** No cambian las políticas.
- **D-10.** La acción de ajustes comprueba la sesión antes de validar y guardar. `getPrintableWorkOrder` empieza con `requireUser()`.
- **D-11.** Todos los campos de Ajustes se validan con Zod en el servidor. El id de la orden también se valida.
- **D-12.** Los módulos de datos llevan `server-only`. `PRINT_COLUMNS` pide solo lo que sale en el documento.
- **D-13.** Hay dos migraciones nuevas y ninguna editada. Las pruebas usan solo Supabase local.
- **D-14.** Los importes siguen en céntimos enteros y con los cálculos existentes.
- **D-15.** ✅ Las reglas del taller están también en la BD: nombre (`workshops_name_length`), CIF/NIF con control (`workshops_tax_id_valid`), dirección, teléfono y email. Coinciden con Zod.
- **D-16.** Sin `any`, `@ts-ignore`, `console.log`, `.skip`, `.only` ni código comentado.
- **D-17.** Se reutiliza lo que ya había: los esquemas de clientes extraídos, `WorkOrderTotalsSummary` (compartido entre la ficha y el documento), `formatLineQuantity`, `buttonClasses`, `FormField`, `TextAreaField` y `formatDate`.
- **D-18.** No hay promesas sueltas. La acción usa `unstable_rethrow` y muestra mensajes en español. La carga del documento lanza un error con su causa.
- **D-19.** Los nombres del código están en inglés y los textos en español, sin faltas.
- **D-20 y D-21.** La vista de impresión y `/settings` están en el recorrido a 360 px y 44 px y pasan en los tres perfiles. Las columnas secundarias de la tabla pasan bajo la descripción en móvil.
- **D-22.** No hay listas nuevas. La tabla de líneas tiene su estado «Sin líneas» y la página tiene su estado de carga.
- **D-23.** Todos los campos usan `FormField`/`TextAreaField`, con `<label>`, el error junto al campo y `aria-invalid`. El botón se deshabilita mientras se envía.
- **D-24.** Se cumplen todos los criterios (ver abajo). No hay nada fuera de alcance: ni email, ni PDF en servidor, ni logotipo, ni firma, ni validez configurable, ni facturas.
- **D-25.** Los commits siguen Conventional Commits en español, con autor `jcmginer` y sin menciones a IA. El `fix` de esta ronda no cambia nada visible para el usuario más allá de lo que ya dice la entrada del `CHANGELOG.md` («se comprueba como el de los clientes»).
- **D-26 a D-33.** No se ven afectadas. D-27 se cumple en el documento: base imponible, IVA (21 %) y total.

## Criterios de aceptación

Cuerpo del issue:

- [x] Vista de impresión de la orden con datos del taller, cliente, vehículo, líneas y totales con IVA desglosado.
- [x] Estilos de impresión (`@media print`) sin navegación.
- [x] Botón «Imprimir / Guardar PDF» desde el navegador (`window.print()`), de al menos 44 px.

Precisión de criterios:

- [x] Migración nueva con dirección (≤ 200), teléfono (validado y normalizado) y email (validado), opcionales, con `check` en la BD y Zod.
- [x] Editables en `/settings` con formulario accesible y e2e del flujo.
- [x] Se imprime en todos los estados: «Presupuesto» si está presupuestada, aceptada o rechazada; «Orden de reparación» si está en taller, lista o entregada.
- [x] Contenido completo: taller (solo lo relleno), número `OR-AAAA-NNNN`, fecha en hora de España, cliente (nombre, NIF si lo tiene, teléfono), vehículo (matrícula, marca, modelo, km de la orden), avería, líneas (tipo, descripción, referencia, cantidad u horas, precio unitario e importe sin IVA) y totales.
- [x] Sin líneas: aviso «Sin líneas» y totales a 0.
- [x] `@media print` sin navegación, cabecera, botones ni enlaces; A4 vertical con márgenes; filas sin partir (`break-inside-avoid`); sin scroll horizontal en móvil.
- [x] Datos con RLS y solo los campos necesarios; una orden de otro taller da «no encontrada».
- [x] Pruebas unitarias y e2e pedidas, en los tres perfiles.

Ampliación de criterios:

- [x] Nombre del taller editable: obligatorio, de 1 a 120 caracteres, como en la BD, con e2e del flujo y de los errores.
- [x] CIF/NIF opcional, normalizado y validado como el de clientes, también en la BD. La nueva restricción sustituye a `workshops_tax_id_format` y es compatible con ella: incluye su formato.
- [x] La «Orden de reparación» muestra «Fecha del presupuesto» y «Fecha de entrada en taller», en hora de España. El «Presupuesto» solo muestra la del presupuesto.
- [x] La orden rechazada sale como «Presupuesto», sin validez y con la marca «Rechazado», también al imprimir.
- [x] La validez de 30 días sale solo en las órdenes presupuestadas y aceptadas.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Comentario desfasado** en `src/lib/workshops.ts:34`: «Normalizado (mayúsculas, sin separadores) cumple también `workshops_tax_id_format`». Esa restricción ya no existe; ahora es `workshops_tax_id_valid`. La prueba `el CIF o NIF normalizado cumple el formato de la base de datos (9 caracteres)` (`src/lib/workshops.test.ts`) sigue siendo cierta, pero se refiere a la regla antigua. Conviene actualizar las dos referencias cuando se toque el fichero.
- **Antes de desplegar** la migración `20261204104923_workshop_tax_id_valid.sql` en producción, hay que ejecutar la consulta de su comentario. Si algún taller tiene un CIF que no cumpla la regla, la migración fallará.
- **Siguen vigentes** de rondas anteriores:
  - «Sin registrar» (fecha de entrada en taller) no tiene prueba; con las transiciones de D-28 no se puede llegar a ese caso.
  - `earliest` (`src/lib/data/work-orders.ts`) es privada en la capa de datos y no tiene prueba unitaria.
  - `readFormText` corta a «máximo + 1» antes de recortar espacios. Con espacios al principio se puede perder el último carácter sin aviso. El patrón ya existía; conviene arreglarlo aparte.
  - La marca se ve «RECHAZADO» en mayúsculas por la clase `uppercase`, aunque el texto del DOM es «Rechazado».
- **Convención de informes:** esta ronda va en un fichero nuevo (`022`), como dice la norma de Testing. La ronda 2 (`021`) también.
