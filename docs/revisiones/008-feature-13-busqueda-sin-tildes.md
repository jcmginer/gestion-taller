# Revisión 008 · feature/13-busqueda-sin-tildes · ronda 2

**Veredicto:** APROBADO

## Pruebas automáticas

| Comprobación | Resultado                                                      |
| ------------ | -------------------------------------------------------------- |
| format:check | ✅                                                             |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                 |
| typecheck    | ✅                                                             |
| test         | ✅ (75 pruebas, 5 ficheros)                                    |
| build        | ✅                                                             |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 18 de BD = 57, a la primera) |

- Las e2e se han ejecutado solo con `npm run test:e2e`, sin `CI` en el entorno, así que se usa `next dev` con las variables de Supabase local que inyecta `playwright.config.ts` (D-13). No ha habido fallos por tiempo: 57/57 en 22 s, sin repeticiones.
- La migración `20261203185551` está aplicada en la base local (`supabase migration list`).
- `src/lib/supabase/types.ts` coincide exactamente con lo que genera `supabase gen types` contra la base local, una vez pasado por prettier.

## Fallo de la ronda 1

**D-24 · cobertura de la prueba de BD: corregido.**

`e2e/customers-isolation.db.spec.ts:207-220` define `ACCENT_PAIRS`, con una entrada por cada letra de la lista de `translate` de la migración (`áàéèíìïóòúùü`, `migración:18`). Las doce letras están, ninguna sobra ni falta.

- **Ambos sentidos.** Cada entrada siembra un nombre con la letra y otro sin ella, y cada término debe encontrar los dos (`:251-255`). Así se comprueba que el término sin tilde encuentra el nombre con tilde y al revés.
- **Mayúsculas.** Cada letra se busca también en mayúscula (`ÁLVAREZ`, `PÀMIES`, `ANDRÉS`, `MERCÈ`, `LLUÍS`, `LÌDIA`, `RAÏMAT`, `GÓMEZ`, `BONÒS`, `ÚBEDA`, `LÙCIA`, `GÜELL`). Se siembran nombres con `Á`, `Ú` y `Ó` en mayúscula («Elena Álvarez», «Rosa Úbeda», «Óscar Güell»).
- **Casos pedidos en la ronda 1.** Se busca «gomez» y «gómez» («Ramón Gómez»), y hay términos con `à è ì ò ù ï`.
- **Detecta regresiones.** Si se quita cualquier letra de `translate`, al menos un término deja de encontrar uno de los dos nombres de su pareja y la prueba falla con un mensaje que indica la letra y el término (`${pair.letter}: «${term}»`).
- Se mantienen los casos de la ronda 1: ñ, letra descompuesta (verificado por bytes: `e` + U+0301 en «César Cano», `:231`), búsqueda parcial («lvar») y comodines («gar_ia», «gar%ia»).

## Criterios de aceptación

- [x] **La búsqueda por nombre ignora tildes y diéresis en ambos sentidos, también en mayúsculas.** `fold_for_search` aplica `normalize(NFC)`, `lower()` y `translate()` al nombre y al término (`migración:18`, `:41-42`). Probado para á é í ó ú ü y sus mayúsculas, y para los acentos graves y la ï (prueba de BD `:222`). «garcia» encuentra «Ana García» y «GARCÍA» encuentra «JOSÉ GARCIA» (`:258-259`).
- [x] **La ñ se mantiene distinta de la n.** No está en la lista de `translate`. «pena» solo encuentra «Rosa Pena»; «peña» y «PEÑA» solo «Íñigo Peña»; «inigo» e «ibanez» no encuentran nada (`:270-276`).
- [x] **Mayúsculas, búsqueda parcial y teléfono siguen igual que en #2.** La rama del teléfono y el `order by` no cambian. Las pruebas de #2 (BD `:175` y e2e `customers.spec.ts:120`) pasan sin tocarlas.
- [x] **La lógica está en la base de datos, en una migración nueva, y sigue respetando RLS y escapando comodines.** Migración nueva; las anteriores no se tocan. `search_customers` sigue siendo `security invoker` con `search_path = ''`. El escape de `\`, `%` y `_` se hace después de `fold_for_search`. `anon` no puede ejecutar ninguna de las dos funciones (prueba `:130-131`, código `42501`).
- [x] **Pruebas: unitarias si hay lógica nueva en `src/lib/`, prueba de BD con tildes y ñ, y e2e que busca «garcia» y encuentra «García».**
  - Unitarias: no hacen falta (D-05). En `src/lib/` solo cambian un comentario (`customers.ts:166`) y los tipos generados.
  - Prueba de BD: completa (ver arriba).
  - e2e: `customers.spec.ts:142-152` busca «garcia» y encuentra «Ana García», y «RUÍZ» encuentra «Marta Ruiz», en los tres perfiles.

## Revisión del resto de directrices

- **Seguridad (D-08 a D-12).** Sin claves ni tokens en el diff. RLS se sigue aplicando (`security invoker`). No hay Server Actions ni rutas nuevas; la búsqueda sigue pasando por el mismo código validado de #2.
- **Datos (D-13 a D-15).** Cambio de esquema en migración nueva. Las pruebas se han ejecutado solo contra Supabase local.
- **Código (D-16 a D-19).** Sin `any`, `@ts-ignore`, `console.log` ni código comentado (el comentario de `:230` explica el caso, no es código). Nombres en inglés y textos en español.
- **Interfaz (D-20 a D-23).** La interfaz no cambia; la prueba de 360 px y 44 px (`customers.spec.ts:200`) sigue pasando.
- **Alcance y Git (D-24, D-25).** Nada fuera de alcance: sin búsqueda difusa ni cambios en vehículos. La entrada de `CHANGELOG.md` en «Cambiado» es clara y menciona ahora los acentos graves («pamies» encuentra «Pàmies») y la ñ.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Acentos graves y `ï`.** Como en la ronda 1, los considero dentro del alcance: el criterio enumera un mínimo, y ahora tienen pruebas. Si el responsable prefiere limitarse a la lista del issue, basta con quitarlos de `translate` y de `ACCENT_PAIRS`.
- **Antes del PR.** Los cambios siguen sin commits, incluida la migración nueva (sin seguimiento). Los hará el Orquestador con Conventional Commits (D-25), junto con los informes 007 y 008.
- **Índice futuro.** Sigue vigente la nota de la ronda 1: `fold_for_search` es `immutable`, así que se podrá indexar `fold_for_search(name)` si la tabla crece.
