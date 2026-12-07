# Revisión 025 · chore/v0.1.0 · ronda 1

**Veredicto:** APROBADO

## Pruebas automáticas

| Comprobación | Resultado                                       |
| ------------ | ----------------------------------------------- |
| format:check | ✅                                              |
| lint         | ✅ (0 avisos)                                   |
| typecheck    | ✅                                              |
| test         | ✅ (355 pruebas en 17 ficheros)                 |
| build        | ✅                                              |
| test:e2e     | No ejecutadas (no cambia código, según encargo) |

## Criterios de aceptación

- [x] Formato Keep a Changelog 1.1.0: `## [Sin publicar]` vacía arriba y `## [0.1.0] - 2026-12-04` (fecha ISO de hoy) con todo lo publicado, agrupado en Añadido, Cambiado y Corregido.
- [x] Enlaces de comparación al final, correctos para `jcmginer/gestion-taller`: `[Sin publicar]` → `compare/v0.1.0...HEAD` y `[0.1.0]` → `releases/tag/v0.1.0` (primera versión, sin anterior con la que comparar).
- [x] CHANGELOG al día (D-25). PR fusionados en `develop` (`git log main..develop`, `gh pr list --state merged`): #1, #2, #3, #4, #5, #6, #7, #8 y #13 tienen sus entradas; #9, #10, #14, #18 y #20 son de herramientas, pruebas o CI sin cambio visible y no necesitan entrada (la base, Vitest/Playwright y la CI ya figuran en las tres primeras líneas). Sin entradas duplicadas ni de cosas no fusionadas: #15 (abierto, sin rama fusionada) no aparece.
- [x] `package.json` con `"version": "0.1.0"` (y `package-lock.json` coherente, en ambos campos).
- [x] El diff (`git diff develop...HEAD`) solo toca `CHANGELOG.md`; commit `chore: versión 0.1.0 en el CHANGELOG` con Conventional Commits en español y sin menciones de autoría ajena.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Issues sin cerrar.** `gh issue list --state closed` está vacío: #1–#8, #13, #14, #18 y #20 siguen abiertos porque sus PR se fusionaron en `develop` y GitHub solo aplica `Closes #n` al fusionar en la rama por defecto (`main`); al fusionar `develop` en `main` tampoco se aplicarán los `Closes` de los PR antiguos. Conviene poner en el PR de la versión `Closes #1, Closes #2, …` (todos los entregados) o cerrarlos a mano tras la fusión. #15 debe quedar abierto.
- **Orden en «Cambiado».** La entrada de #6 (talleres que no se pueden borrar) va después de la de #13; el resto de la sección sigue el orden por issue. Es cosmético.
- **«Cambiado» y «Corregido» en una primera versión.** Describen cambios respecto a estados que nunca se publicaron (el precio por hora de 45 €, la búsqueda con tildes, la búsqueda que se borraba). Keep a Changelog no lo prohíbe y aporta contexto, pero podrían fundirse en «Añadido» si se prefiere que la 0.1.0 describa solo lo que hay. Decisión del responsable.
