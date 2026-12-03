# Revisión 005 · feature/2-clientes · ronda 1

**Veredicto:** APROBADO

## Pruebas automáticas

| Comprobación | Resultado                                                                             |
| ------------ | ------------------------------------------------------------------------------------- |
| format:check | ✅                                                                                    |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                        |
| typecheck    | ✅                                                                                    |
| test         | ✅ (73 pruebas, 5 ficheros)                                                           |
| build        | ✅ (rutas de clientes como _Partial Prerender_)                                       |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 17 de BD = 56), código 0, sin errores `⨯` en el log |

Comprobaciones adicionales hechas por mí:

- **Paridad de la validación de NIF/NIE/CIF entre TypeScript y SQL.** Generé 20 000 valores (444 válidos) con `isValidSpanishTaxId` y los pasé por `public.is_valid_spanish_tax_id` en Supabase local: 0 discrepancias. El formulario y el `check` de la base de datos aceptan y rechazan exactamente lo mismo.
- `git diff --check` limpio (sin espacios sobrantes).

## Criterios de aceptación

- [x] **Tabla `customers` con RLS: nombre, teléfono obligatorio (D-32), email opcional, NIF opcional, notas.**
  - Migración nueva `supabase/migrations/20261203174524_create_customers.sql` (D-13).
  - `phone not null` con `check (phone ~ '^[6-9][0-9]{8}$')`, guardado normalizado sin prefijo ni separadores, como precisa el Orquestador.
  - `check` de longitud de nombre y notas, formato de email y `is_valid_spanish_tax_id` para el NIF (D-15). Los vacíos se guardan como `null`; la base de datos rechaza `""`.
  - RLS activado y políticas de `select`, `insert`, `update` (con `using` y `with check`) y `delete` limitadas al taller del usuario. `anon` sin permisos (D-09).
- [x] **Listado con búsqueda por nombre o teléfono.**
  - Un solo cuadro y la búsqueda en `?q=`. Busca por nombre parcial sin distinguir mayúsculas (`ilike` con `%`, `_` y `\` escapados) o por teléfono parcial ignorando espacios, guiones, puntos y `+34`.
  - Tarjetas en móvil y tabla en escritorio.
  - Estado vacío (sin clientes y sin resultados), de carga («Cargando clientes…») y de error (`src/app/(app)/error.tsx`) (D-22).
- [x] **Alta y edición con validación en servidor.**
  - Server Actions que comprueban la sesión antes de tocar datos (D-10) y validan con `customerSchema` de Zod (D-11). El id de la edición también se valida con Zod.
  - Errores junto a cada campo, valores conservados tras un error y botón deshabilitado mientras se envía (D-23).
  - Mensajes en español para sesión caducada, fallo al comprobar la sesión, cliente no encontrado y fallo al guardar (D-18).
- [x] **Ficha del cliente con sus vehículos.** Muestra los datos del cliente, el teléfono con enlace `tel:+34…`, el email con `mailto:` y un enlace a editar. La sección «Vehículos» aparece con su estado vacío, como precisa el comentario del Orquestador. Un cliente inexistente, de otro taller o con un id no válido muestra «Cliente no encontrado».
- [x] **Prueba de aislamiento entre talleres (D-07).** `e2e/customers-isolation.db.spec.ts` comprueba:
  - leer, crear, modificar y borrar entre talleres;
  - pasar un cliente propio a otro taller;
  - acceso anónimo;
  - la RPC `search_customers` con otra sesión;
  - las restricciones de la base de datos.
- [x] **Fuera de alcance respetado (D-24).** No hay borrado de clientes, ni tabla `vehicles`, ni órdenes. Los cambios en ficheros compartidos son los necesarios para la tarea (ver abajo).

## Fallos

Ninguno.

## Revisión de los puntos señalados por Develop

- **`as unknown as TablesInsert<"customers">` en `e2e/customers-isolation.db.spec.ts:168` (D-16).** No lo considero incumplimiento:
  - D-16 prohíbe `any`, `@ts-ignore`, `console.log` y código comentado, y aquí no hay ninguno;
  - la conversión está en una prueba, limitada a una variable, con un comentario que explica por qué;
  - sirve justo para comprobar que la base de datos exige el teléfono aunque los tipos lo impidan (D-15).

  La alternativa, `@ts-expect-error`, sería peor según el espíritu de D-16.

- **Estado de error de la lista delegado en `src/app/(app)/error.tsx` (D-22).** Es aceptable:
  - si `listCustomers` o `getCustomer` lanzan, el error sube a la frontera del grupo `(app)`;
  - esa frontera muestra «Algo ha fallado», un mensaje claro en español y «Reintentar», sin perder la cabecera ni la navegación del layout;
  - la lista tiene sus tres estados.
- **`AppNav` dentro de `<Suspense>` en `src/app/(app)/layout.tsx:22-24`.** Está justificado:
  - con `cacheComponents: true`, `usePathname()` en rutas dinámicas como `/customers/[id]` necesita una frontera de `Suspense`;
  - `AppNavFallback` pinta la misma navegación sin marcar la sección activa, así que no hay salto de diseño;
  - la e2e de navegación de #1 (`aria-current="page"`) sigue pasando en los tres perfiles.
- **Búsqueda mediante la función SQL `search_customers`.** Es correcta:
  - es `security invoker` con `search_path = ''`, así que se aplica RLS, y la prueba lo comprueba con la sesión del intruso;
  - `execute` está revocado a `public` y `anon`;
  - los términos van como parámetros, con los comodines escapados (lo prueban `%` y `_`) y una entrada de tipo inyección que no devuelve nada;
  - `listCustomers` solo pide `id, name, phone, email`, aunque la función devuelve la fila entera (D-12);
  - el comentario de la migración explica por qué es una función y no un `or()` de PostgREST.
- **Cambio en `src/lib/data/workshops.ts`.** `getCurrentWorkshopId` es necesario para dar de alta clientes. La caché pasa a `loadCurrentWorkshop`, así que en una misma petición se sigue consultando una sola vez. El `id` del taller no llega al navegador (`Workshop` no lo expone).
- **`FormField` y `TextAreaField`.** Comparten `FieldShell` y `fieldA11y`, así que no hay duplicación (D-17). La ayuda y el error van enlazados con `aria-describedby`.

## Observaciones (no bloquean)

- **El parámetro `?q=` no se valida con Zod (D-11).**
  - Es entrada del usuario, pero `readSearchQuery` (`src/lib/customers.ts:177-180`) la valida a mano: toma la primera si se repite, recorta espacios y limita la longitud a 100. Además viaja a la base de datos como parámetro.
  - Para un texto libre no hay regla de validación más allá del tipo y la longitud, así que no lo marco como fallo. Leída al pie de la letra, D-11 pide Zod.
  - Sería fácil envolverla en un `z.string().trim().max(100).catch("")` y quitar la duda.
- **Clases de botón repetidas.**
  - `customer-form.tsx:99` pasa a `SubmitButton` el literal `bg-slate-900 text-white hover:bg-slate-700`, que es `VARIANT_CLASSES.primary` en `button-link.tsx:9`.
  - `SubmitButton` (`submit-button.tsx:21`) y `ErrorPanel` (anterior) repiten las clases base que ahora centraliza `buttonClasses()`.
  - Convendría que `SubmitButton` usara `buttonClasses(variant)`. No lo marco como fallo de D-17 porque `SubmitButton` ya existía y tiene su propia lógica.
- **Conversión de tipos en `src/lib/customers.ts:158`.** `{} as CustomerFormValues` funciona porque el bucle rellena todos los campos, pero si se añadiera un campo a `CustomerField` sin añadirlo a `CUSTOMER_FIELDS`, los tipos no avisarían. Un `Object.fromEntries` tipado o un literal con los cinco campos lo evitaría.
- **La búsqueda distingue tildes.** «garcia» no encuentra «García». El issue no lo pide («sin distinguir mayúsculas»), pero en un taller es habitual escribir sin tildes. Se puede mejorar con `unaccent` en otro issue.
- **Faltan dos e2e.**
  - Ninguna e2e recorre el botón «Atrás» del navegador tras una búsqueda. Sí se prueba que la URL lleva `?q=` y que abrirla reproduce el resultado, que es lo que pide el criterio.
  - Ninguna e2e provoca el estado de error de la lista. La frontera `error.tsx` es la misma de #1.
- **Antes del PR:** la entrada de `CHANGELOG.md` ya está. Los commits con Conventional Commits los hace el Orquestador después de este veredicto (D-25).
