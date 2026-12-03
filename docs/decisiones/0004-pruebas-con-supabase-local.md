# 0004 · Pruebas contra Supabase local

- **Estado:** aceptada
- **Fecha:** 2026-12-03

## Contexto

Las pruebas e2e y de aislamiento (D-07) crean usuarios, talleres y órdenes. Si se ejecutaran contra el proyecto de Supabase de producción, lo llenarían de datos de prueba y dependerían de su estado.

## Decisión

- Las pruebas se ejecutan siempre contra una instancia **local** de Supabase en Docker (`npm run db:start`), en desarrollo y en GitHub Actions.
- El esquema local se construye con las mismas migraciones de `supabase/migrations/` (`npm run db:reset`), así que lo probado es lo que se publica.
- `playwright.config.ts` lee las credenciales locales con `supabase status` y se las pasa a la app; nunca usa las de `.env.local`.
- Las pruebas usan un puerto propio (3100) para no reutilizar por error un servidor de desarrollo conectado a producción.
- Las migraciones se aplican a producción a mano y de forma explícita (`npm run db:push`), solo desde `main`.

## Consecuencias

- Producción solo contiene los datos de demostración preparados para la entrega.
- Para ejecutar las pruebas e2e en local hace falta Docker en marcha.
- La CI tarda algo más porque arranca la base de datos local.
