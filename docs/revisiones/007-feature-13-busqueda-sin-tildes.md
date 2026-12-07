# Revisión 007 · feature/13-busqueda-sin-tildes · ronda 1

**Veredicto:** RECHAZADO

## Pruebas automáticas

| Comprobación | Resultado                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| format:check | ✅                                                                                                                  |
| lint         | ✅ (sin errores ni avisos, `--max-warnings=0`)                                                                      |
| typecheck    | ✅                                                                                                                  |
| test         | ✅ (75 pruebas, 5 ficheros)                                                                                         |
| build        | ✅                                                                                                                  |
| test:e2e     | ✅ (13 pruebas × 3 dispositivos + 18 de BD = 57). Pasa en las 3 últimas ejecuciones completas y en serie; ver abajo |

Además, `src/lib/supabase/types.ts` coincide exactamente con lo que genera `supabase gen types` contra la base local con la migración aplicada.

### Fallos aislados de e2e por tiempo

La máquina tenía carga alta (media de 6 a 7) durante las primeras ejecuciones. Cuando la suite tardaba más de un minuto, fallaban pruebas sueltas por esperas de 5 s:

| Ejecución                                | Resultado                                                                                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (completa, 57 s)                       | 56/57. Falla `[android] customers.spec.ts:82` (edita un cliente): el botón seguía en «Guardando…» al vencer la espera                                |
| 2 (completa, 1,2 min)                    | 54/57. Fallan en iPhone `customers.spec.ts:23`, `:82` y `:120`, todas por esperas de navegación                                                      |
| 3 (completa, `--workers=1`)              | 57/57                                                                                                                                                |
| 4 (completa, 1,3 min)                    | 52/57. Fallan `[iphone] customers.spec.ts:200`, `customers-isolation.db.spec.ts:139` y `:203`, `workshops-isolation.db.spec.ts:39` y una más         |
| `customers.spec.ts` × 5                  | 63/75. Fallos repartidos en las pruebas de alta, edición y búsqueda, en los tres perfiles: esperas de navegación y `Target page ... has been closed` |
| Proyecto `aislamiento` × 3               | 54/54                                                                                                                                                |
| 5, 6 y 7 (completas, unos 24 s cada una) | 57/57                                                                                                                                                |

No los considero fallos de la rama:

- **No hay un patrón.** Cada vez fallan pruebas distintas, y la mayoría son de alta y edición, que esta rama no toca. Con la máquina descargada, la suite pasa entera tres veces seguidas en 24 s.
- **La consulta nueva es rápida.** `explain analyze` de `search_customers('garcia')` tarda 11 ms. `fold_for_search` es `immutable` y `parallel safe`, y la tabla tiene pocas filas.
- **La prueba de BD nueva (`:203`) es estable.** Falló una vez, junto con otras tres pruebas de BD que no cambian. Repetida tres veces aislada, pasa siempre.

## Criterios de aceptación

- [x] **La búsqueda por nombre ignora tildes y diéresis en ambos sentidos, también en mayúsculas.**
  - `fold_for_search` aplica `normalize(NFC)`, luego `lower()` y luego `translate()` de una lista cerrada (`migración:18`). Se aplica igual al nombre guardado y al término (`migración:41-42`).
  - Lo he comprobado en la base local: «ÁLVAREZ ÚBEDA gómez» coincide con «alvarez ubeda GÓMEZ». Una «é» descompuesta (`e` + U+0301) también coincide; la prueba la siembra con esa forma, verificado por bytes.
  - Funciona, pero las pruebas no cubren todas las letras de la lista (ver fallo 1).
- [x] **La ñ se mantiene distinta de la n.** La ñ no está en la lista de `translate`. Probado: «pena» no encuentra «Peña», «peña» y «PEÑA» sí, «inigo» no encuentra «Íñigo» e «ibanez» no encuentra «Ibáñez». La ç también se conserva.
- [x] **Mayúsculas, búsqueda parcial y teléfono siguen igual que en #2.**
  - El `ilike` se sustituye por `lower()` dentro de `fold_for_search`, con `like`.
  - La rama del teléfono y el `order by` no cambian.
  - Las pruebas de búsqueda de #2 (BD y e2e) pasan sin tocarlas.
- [x] **La lógica está en la base de datos, en una migración nueva, y sigue respetando RLS y escapando comodines.**
  - Fichero nuevo `20261203185551_search_customers_ignore_accents.sql`. Las dos migraciones anteriores no se tocan (D-13).
  - `search_customers` mantiene la misma firma, `security invoker` y `search_path = ''`, así que RLS sigue aplicándose (D-09).
  - El escape de `\`, `%` y `_` se hace después de `fold_for_search`, que no los altera. Probado con «gar_ia» y «gar%ia».
  - Permisos comprobados con `has_function_privilege`: `anon` no puede ejecutar ninguna de las dos funciones, `authenticated` sí. La prueba de BD lo confirma (`42501`).
  - Como `search_customers` es `security invoker`, `authenticated` necesita ejecutar `fold_for_search`, así que conceder el permiso es correcto.
- [ ] **Pruebas: unitarias si hay lógica nueva en `src/lib/`, prueba de BD con tildes y ñ, y e2e que busca «garcia» y encuentra «García».**
  - Unitarias: no hacen falta (D-05). En `src/lib/` solo cambia un comentario (`customers.ts:166`) y los tipos generados.
  - e2e: `customers.spec.ts:142-152` busca «garcia» y encuentra «Ana García». También busca «RUÍZ» y encuentra «Marta Ruiz», en los tres perfiles.
  - Prueba de BD: existe y cubre la ñ, pero le faltan casos (fallo 1).

## Fallos

1. **D-24** · `e2e/customers-isolation.db.spec.ts:203-251` (frente a `supabase/migrations/20261203185551_search_customers_ignore_accents.sql:18`) · La prueba de BD no cubre todo lo que hace la función.
   - **Letras añadidas por Develop.** `fold_for_search` también quita los acentos graves y la diéresis de la i (`à è ì ò ù ï`). Ningún nombre ni término de la prueba lleva esas letras, así que ese comportamiento nuevo no tiene prueba. Si alguien recorta la lista, nada avisa.
   - **Letras que pide el criterio.** El criterio enumera «á é í ó ú ü y sus mayúsculas», y faltan casos:
     - `Á` y `Ú` en mayúsculas no aparecen ni en los datos ni en los términos;
     - `ó` en minúscula solo aparece en «Gómez», que nunca se busca.

   **Qué se espera:** añadir casos en ambos sentidos para cada letra de la lista de `translate`. Por ejemplo:
   - sembrar «Pàmies», «Lluís», «Puigcercòs» y «Joan Lluís Moià»;
   - buscar «pamies», «PÀMIES», «LLUIS» y un término con `ï` (como «Raïmat»);
   - buscar «ALVAREZ» para encontrar «Álvarez», «ÚBEDA» para encontrar «Ubeda» y «gomez» para encontrar «Gómez».

   Sin esos casos, las pruebas no cubren el criterio de las letras ni las vocales con acento grave que añadió Develop.

## Observaciones (no bloquean)

- **Acentos graves y `ï` (D-24, alcance).** Los considero dentro del alcance. El objetivo del issue es que la búsqueda «no dependa de cómo se escriban las tildes», y el criterio dice «incluye á é í ó ú ü», que es un mínimo y no una lista cerrada. En un taller en Cataluña o en la Comunidad Valenciana, «Pàmies» o «Lluís» son tan corrientes como «García». No es búsqueda difusa (que sí está fuera de alcance), y la ñ y la ç se conservan. Eso sí, al ampliar la lista hacen falta sus pruebas (fallo 1). Si el responsable prefiere limitarse a la lista del issue, basta con quitar esas seis letras de `translate`.
- **CHANGELOG.** La entrada va en «Cambiado», es correcta y está en español claro. Podría mencionar los acentos graves («Pàmies», «Lluís») para que el taller sepa que también funcionan.
- **Índice futuro.** `fold_for_search` es `immutable`, así que más adelante se podrá crear un índice de expresión (por ejemplo, trigramas sobre `fold_for_search(name)`) si la tabla crece. Con `like '%…%'` y pocas filas por taller no hace falta ahora; ya pasaba igual con el `ilike` de #2.
- **`normalize()` e `immutable`.** El resultado de `normalize` depende de la versión de Unicode de Postgres. Para estas letras es estable; solo importaría si hubiera un índice y se actualizara Postgres.
- **e2e locales en modo CI: no sirven tal cual.** Intenté reproducir la CI en local (`CI=1`, servidor de producción) y fallaron todos los inicios de sesión. `npm run build` incrusta `NEXT_PUBLIC_SUPABASE_URL` desde `.env.local`, que apunta al proyecto de Supabase de producción, así que la app compilada no hablaba con la base local. Detuve la ejecución. Los usuarios de prueba existen solo en local, así que los intentos de inicio de sesión contra producción fallaron, y no hay constancia de que se escribiera nada allí. No es un fallo de la rama, pero conviene saberlo: antes de `next start` en local con las e2e hay que compilar con las variables de Supabase local. La CI no se ve afectada, porque no tiene `.env.local`.
- **Fragilidad de las e2e con carga.** Se repite lo que vimos en la revisión 006: con la máquina cargada fallan esperas de 5 s tras acciones del servidor. Si pasa también en la CI, conviene subir los márgenes de esas esperas.
- **Antes del PR.** Los cambios aún no tienen commits. Los hará el Orquestador con Conventional Commits (D-25).
