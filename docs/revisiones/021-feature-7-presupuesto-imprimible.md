# Revisión 021 · feature/7-presupuesto-imprimible · ronda 2

**Veredicto:** RECHAZADO

Ronda 2 del issue #7, con los criterios del cuerpo, de «Precisión de criterios» y de la «Ampliación de criterios» que decidió el responsable después de la ronda 1. He revisado otra vez toda la rama (`git diff develop...HEAD`). Desde la ronda 1 hay dos commits nuevos de Develop, sin push: `88057b8` (nombre y CIF del taller editables en Ajustes) y `691d4a9` (fechas del presupuesto y de entrada en taller y marca «Rechazado»).

**Base de datos verificada.** He ejecutado `npm run db:reset` antes de las e2e y todas las migraciones se aplican desde cero. Esta ronda no añade ninguna migración ni edita las que había.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío.

## Pruebas automáticas

| Comprobación                                        | Resultado                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| format:check                                        | ✅                                                                                                                    |
| lint                                                | ✅ (sin avisos, `--max-warnings=0`)                                                                                   |
| typecheck                                           | ✅                                                                                                                    |
| test                                                | ✅ (305 pruebas, 16 ficheros; 8 más que en la ronda 1)                                                                |
| build                                               | ✅ (sin avisos)                                                                                                       |
| test:e2e (tras `npm run db:reset`, `next dev`)      | ✅ 183/183: 42 × 3 dispositivos (escritorio, Android e iPhone) + 57 de aislamiento; ninguna inestable                 |
| test:e2e con `CI=1` (build de producción, 1 worker) | ✅ 32/32 sin reintentos: `work-order-print` (5 × 3), `workshop-settings` (2 × 3) y `workshops-isolation.db` (11)      |
| e2e nueva o ampliada de esta ronda                  | ✅ `workshop-settings.spec.ts:136` (nombre y CIF) y `work-order-print.spec.ts` (fechas, rechazado, marca al imprimir) |
| e2e de BD del CIF del taller                        | ⚠️ Solo prueba el formato (`workshops-isolation.db.spec.ts:150`, `b-1234567`), no el control: ver el fallo 1 (D-15)   |

## Puntos pedidos por el Orquestador

1. **CIF del taller en la base de datos (D-15).** Es un fallo; ver _Fallos_.
   - `customers.tax_id` tiene `customers_tax_id_valid check (public.is_valid_spanish_tax_id(tax_id))`. Ese `check` valida el formato y también la letra o el dígito de control, con la misma regla que `isValidSpanishTaxId`.
   - `workshops.tax_id` solo tiene `workshops_tax_id_format check (tax_id ~ '^[A-Z0-9]{9}$')`.
   - Lo he comprobado en la BD local. `'B12345675'` (control erróneo) cumple el formato de `workshops`, pero `public.is_valid_spanish_tax_id` devuelve `false`. Lo mismo con `'123456789'`.
   - El rol `authenticated` tiene permiso de `update` sobre `workshops`, y `workshops_update_own` deja al dueño cambiar su fila. Así que, saltándose el formulario, la API guarda un CIF que Zod rechazaría y que en un cliente la base de datos no admitiría.
   - Antes de esta ronda no pasaba nada, porque el CIF del taller no se podía editar desde la app. Ahora es una entrada del usuario que sale en los documentos que se entregan al cliente. El criterio pide validarlo «como el de clientes», y el de clientes se impone en la BD.
   - La función `public.is_valid_spanish_tax_id` ya existe, así que hace falta una migración nueva de una sola restricción. Por eso entra en «salvo que hicieran falta».
2. **Refactor de `optionalTaxIdSchema()` (`src/lib/customers.ts:113`).** No cambia el comportamiento de los clientes.
   - Es exactamente la misma cadena de antes: `optionalText()`, luego `normalizeTaxId`, luego `isValidSpanishTaxId`, con el mismo mensaje.
   - `customerSchema.taxId` la usa ahora.
   - Las pruebas de `customers.test.ts` (normalización, `12345678A` rechazado, vacío a `null`) pasan sin cambios, igual que las e2e de clientes.
   - Es una función factoría (devuelve un esquema nuevo en cada llamada), así que no se comparte estado entre los dos esquemas.
3. **Fecha de entrada en taller.**
   - `PRINT_COLUMNS` (`src/lib/data/work-orders.ts:126`) pide del historial solo `status, changed_at`. `.eq("entries.status", "in_progress")` filtra las filas incrustadas, no la orden, porque no usa `!inner`. Así, una orden sin entrada sigue saliendo. Es lo mínimo necesario (D-12).
   - La consulta sigue en un módulo con `server-only`, y pasa por `requireUser()` y por la validación del id.
   - La fecha se formatea con `formatDate` (`Europe/Madrid`). La e2e la fuerza a `2026-12-31T23:30:00Z` y comprueba «1 de enero de 2027», así que la hora de España está comprobada.
   - Si no hay registro, sale «Sin registrar» (`print/page.tsx:93`). Ninguna e2e cubre este caso, pero con las transiciones actuales no se puede llegar a él: ver _Observaciones_.
4. **Marca «Rechazado».**
   - El `<p data-testid="document-mark">` no lleva `print:hidden`. Tampoco está dentro de ningún elemento que lo lleve: el único es la barra de botones, y la marca está dentro de `<article>`.
   - Se distingue por el borde rojo, no por el fondo, así que sale aunque el navegador no imprima los fondos.
   - La e2e emula `print` y comprueba que la navegación desaparece, que la marca sigue visible con el texto «Rechazado» y que no aparece el texto de validez.

## Revisión por directrices

- **D-01 a D-04.** Pasan todas, como se ve en la tabla.
- **D-05.** Las funciones nuevas de `src/lib/` tienen pruebas:
  - `workOrderDocumentMark` y `showsWorkshopEntryDate`, con todos los estados.
  - `workOrderDocumentValidity` cambiada: el rechazado sale sin validez.
  - `workshopSettingsSchema`: nombre vacío, en blanco, de 120 y de 121 caracteres; CIF, NIF y NIE normalizados; control erróneo; formato no válido; 9 caracteres tras normalizar.
  - `readWorkshopSettingsFormValues` con los dos campos nuevos.

  `optionalTaxIdSchema` se prueba a través de `customerSchema` y de `workshopSettingsSchema`. `earliest` es privada y está en la capa de datos (ver _Observaciones_).

- **D-06.** La edición del nombre y del CIF tiene e2e de principio a fin en los tres perfiles:
  - errores junto a cada campo y `aria-invalid`;
  - se conserva lo escrito;
  - no se guarda nada mientras hay errores;
  - se guarda normalizado;
  - el nombre se ve en la cabecera y el CIF en el panel;
  - el CIF se puede vaciar.

  Las fechas y la marca se comprueban en las e2e de impresión.

- **D-07.** No hay tablas nuevas.
- **D-08.** No hay secretos.
- **D-09.** No cambian las políticas.
- **D-10.** La acción de ajustes sigue comprobando la sesión antes de validar y guardar.
- **D-11.** El nombre y el CIF se validan con Zod en el servidor.
- **D-12.** El historial se consulta con lo mínimo necesario. `Workshop` ya tenía `name` y `taxId`.
- **D-13.** No hay migraciones nuevas ni editadas.
- **D-14.** No cambian los importes.
- **D-15.** ❌ El CIF del taller no tiene en la BD la validación del control (fallo 1). El nombre sí cumple: `workshops_name_length` (`btrim` 1–120) concuerda con Zod (`trim`, 1–120).
- **D-16.** Sin `any`, `@ts-ignore`, `console.log`, `.skip`, `.only` ni código comentado.
- **D-17.** Se reutiliza lo que ya había:
  - el esquema de NIF de clientes, que ahora se extrae a `optionalTaxIdSchema`;
  - `formatDate`;
  - `InlineData`;
  - `FormField`.
- **D-18.** No hay promesas sueltas. Los mensajes de error están en español.
- **D-19.** Los nombres del código están en inglés (`workshopEntryAt`, `showsWorkshopEntryDate`) y los textos en español, sin faltas.
- **D-20 y D-21.** La ruta de impresión y `/settings` siguen en el recorrido a 360 px y 44 px de `work-orders.spec.ts`, y pasan en los tres perfiles.
- **D-22.** No hay listas nuevas.
- **D-23.** Los campos nuevos usan `FormField`, con `<label>`, el error junto al campo y `aria-invalid`. El botón se deshabilita mientras se envía.
- **D-24.** Se cumplen todos los criterios salvo uno: el CIF «validado como el de clientes» solo se valida así en Zod (ver fallo 1). No hay nada fuera de alcance.
- **D-25.** `feat: nombre y CIF del taller editables en los ajustes` y `feat: fechas de presupuesto y de entrada en taller y marca de rechazado en el documento impreso` siguen Conventional Commits en español, con autor `jcmginer` y sin menciones a IA. Las dos entradas de «Añadido» del `CHANGELOG.md` están al día.
- **D-26 a D-33.** No se ven afectadas.

## Criterios de aceptación

Los de la ronda 1 se siguen cumpliendo; el único que cambia es la validez del rechazado, ver abajo. Ampliación:

- [x] Nombre del taller editable en Ajustes: obligatorio, de 1 a 120 caracteres (como en la BD), con e2e del flujo y de los errores.
- [ ] CIF/NIF opcional, normalizado y validado como el de clientes, compatible con `workshops_tax_id_format`. Se normaliza y valida con Zod igual que el de clientes, pero en la BD solo se impone el formato y no el control, como sí se hace con los clientes (fallo 1).
- [x] La «Orden de reparación» lleva «Fecha del presupuesto» (alta) y «Fecha de entrada en taller» (del historial), en hora de España.
- [x] El «Presupuesto» solo lleva la fecha del presupuesto.
- [x] La orden rechazada sale como «Presupuesto», sin texto de validez y con la marca «Rechazado», también al imprimir.
- [x] La validez de 30 días sale solo en las órdenes presupuestadas y aceptadas.

## Fallos

1. **D-15** · `supabase/migrations/20261203163801_create_workshops.sql:10` (restricción `workshops_tax_id_format`) · El CIF/NIF del taller ya es una entrada del usuario: se edita en Ajustes y sale en los documentos que se entregan al cliente. Pero la base de datos solo comprueba que tiene 9 caracteres alfanuméricos. Con la API (`update` permitido al dueño) se puede guardar un CIF con la letra o el dígito de control mal, como `B12345675`, que Zod rechaza. Los clientes no tienen este hueco: `customers_tax_id_valid` usa `public.is_valid_spanish_tax_id`. **Se espera:**
   - Una migración **nueva** en `supabase/migrations/` que añada a `workshops` un `check (public.is_valid_spanish_tax_id(tax_id))`. Puede sustituir a `workshops_tax_id_format` o convivir con ella; el criterio pide que la regla sea compatible con esa restricción.
   - Ampliar `la base de datos valida los datos del taller` (`e2e/workshops-isolation.db.spec.ts:143`) con al menos un CIF de formato correcto y control erróneo (`B12345675`) y un NIF con letra errónea (`12345678A`), los dos con `23514`.
   - Que un CIF válido (`B12345674`) se siga aceptando.
   - Antes de aplicar la migración en producción, comprobar que ningún taller tiene ya un `tax_id` que no la cumpla. Si lo hubiera, la migración fallaría.

## Observaciones (no bloquean)

- **Una ronda por fichero.** El Orquestador ha pedido añadir esta ronda al mismo informe. La norma de Testing y los informes 001–019 usan un fichero por ronda (`NNN-<rama>.md`). Lo he hecho así porque lo ha pedido el Orquestador, pero conviene decidir qué convención se sigue.
- **«Sin registrar» no tiene prueba.** Con las transiciones de D-28 no se puede llegar a una orden en taller, lista o entregada sin el cambio a «en taller» en el historial. Es un caso defensivo y está bien que exista. Si se quiere cubrir, se podría probar con una e2e que borre la fila del historial con el cliente de administración.
- **`earliest` (`src/lib/data/work-orders.ts:455`).** Es lógica nueva pero privada en la capa de datos, como `sortLines` o `totalsOf`, que tampoco tienen prueba unitaria. Hoy solo puede recibir 0 o 1 fechas, porque una orden entra en el taller una sola vez. Si se quisiera probar, habría que moverla a un módulo de `src/lib/` sin `server-only`.
- **Nombre recortado sin avisar si empieza por espacios.** `readFormText(formData, "name", 121)` corta lo escrito a 121 caracteres antes de validar. Un ejemplo: « » seguido de 120 letras se corta a « » + 119 letras. Al recortar los espacios quedan 119 letras, que se aceptan, así que se guarda el nombre sin su última letra y sin ningún aviso. Pasa lo mismo con la dirección (`WORKSHOP_ADDRESS_MAX_LENGTH + 1`) y con la descripción de la orden (`WORK_ORDER_DESCRIPTION_MAX_LENGTH + 1`). Es un caso muy raro y el patrón ya existía; conviene arreglarlo aparte, por ejemplo validando el `FormData` sin recortar o recortando con más margen.
- **La marca se ve en mayúsculas.** Por la clase `uppercase` se ve «RECHAZADO», aunque el texto del DOM es «Rechazado». Encaja con «marca visible», pero conviene saberlo por si el responsable prefiere el texto tal cual.
- **Estados desconocidos.** `workOrderDocumentMark` y `showsWorkshopEntryDate` lanzan `RangeError` con un estado desconocido, porque pasan por `workOrderDocumentKind`. Solo se prueba en `workOrderDocumentKind`, igual que en la ronda 1 con el título y la validez.
- **Campo del CIF sin `maxLength`.** No tiene `maxLength={WORKSHOP_TAX_ID_INPUT_MAX_LENGTH}` en el `input`, al contrario que el precio por hora. Al repintar, lo escrito se corta a 31 caracteres. No da ningún error, pero sería más coherente con los otros campos.
- Las observaciones de la ronda 1 sobre el nombre y el CIF no editables, la fecha de la orden de reparación y la validez del rechazado ya están resueltas con la ampliación. Las demás siguen vigentes.
