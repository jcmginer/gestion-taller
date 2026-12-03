# 0002 · Importes en céntimos enteros

- **Estado:** aceptada
- **Fecha:** 2026-12-03

## Contexto

Las órdenes de reparación suman mano de obra, recambios e IVA. Con decimales en coma flotante, `0.1 + 0.2 !== 0.3` y los totales acaban descuadrando por un céntimo.

## Decisión

Todos los importes se guardan y calculan como enteros en céntimos (`integer` en Postgres, `number` entero en TypeScript). Solo se convierten a euros al mostrarlos, con `formatEuros`.

## Consecuencias

- Totales exactos y comparables en las pruebas.
- Los formularios convierten la entrada del usuario (`"12,50"`) a céntimos (`1250`) en un único punto validado.
