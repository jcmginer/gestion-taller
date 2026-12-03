# 0004 · Pruebas contra Supabase local

- **Estado:** aceptada
- **Fecha:** 2026-12-03

## Contexto

Las pruebas e2e y de aislamiento (D-07) crean usuarios, talleres y órdenes. Si se ejecutaran contra el proyecto de Supabase de producción, lo llenarían de datos de prueba y dependerían de su estado.

## Decisión

- Las pruebas se ejecutan siempre contra una instancia **local** de Supabase en Docker (`npm run db:start`), en desarrollo y en GitHub Actions.
- El esquema local se construye con las mismas migraciones de `supabase/migrations/` (`npm run db:reset`), así que lo probado es lo que se publica.
- `playwright.config.ts` lee las credenciales locales con `supabase status` y se las pasa a la app; nunca usa las de `.env.local`.
- Las pruebas arrancan siempre su propio servidor de la app, en un puerto propio (3100), y nunca reutilizan uno ya abierto: un servidor de desarrollo normal usa `.env.local` y habla con producción. No existe un modo para lanzarlas contra un servidor externo; si se define `E2E_BASE_URL` (el antiguo modo), se detienen con un mensaje que lo explica.
- Antes de arrancar ningún servidor ni prueba, `playwright.config.ts` comprueba que la URL de Supabase es local (`localhost`, `127.0.0.1` o `::1`, con `isLocalUrl` de `src/lib/local-url.ts`). Si no lo es, se detiene sin lanzar servidor ni pruebas y dice qué URL encontró y cómo corregirlo.
- En modo CI (`CI=1`) la app se sirve con `next start`, que usa un build ya hecho con `NEXT_PUBLIC_SUPABASE_URL` incrustada. Ese build lo hace siempre `npm run build:e2e`: compila contra Supabase local (o se detiene si la URL no es local) y deja el testigo `.next/e2e-supabase.json` con el `BUILD_ID` y la URL. Las e2e solo reutilizan el `.next` si el testigo coincide con el `BUILD_ID` actual y con la Supabase local; si no (por ejemplo, tras un `npm run build` normal con `.env.local`), recompilan antes de arrancar. Cada `next build` genera un `BUILD_ID` nuevo, así que un build ajeno nunca pasa por bueno.
- `npm run build` y el despliegue de Vercel no cambian: usan sus variables de siempre.
- Las migraciones se aplican a producción a mano y de forma explícita (`npm run db:push`), solo desde `main`.

## Cómo ejecutar las e2e

```bash
npm run db:start          # Supabase local en Docker
npm run test:e2e          # modo normal: next dev contra Supabase local
CI=1 npm run test:e2e     # modo CI: recompila contra Supabase local si hace falta y usa next start
```

`npm run build:e2e` ejecuta TypeScript directamente con Node, por eso el proyecto pide Node 22.18 o posterior (o 23.6 o posterior en la rama 23), según `engines` de `package.json`.

En modo CI en local no hace falta compilar antes: si el `.next` no lo hizo `npm run build:e2e`, las e2e lo rehacen (tarda un par de minutos más). Para preparar el build a mano: `npm run build:e2e`. Después de unas e2e en modo CI, el `.next` apunta a Supabase local; para desplegar o probar con producción, vuelve a ejecutar `npm run build`.

## Consecuencias

- Producción solo contiene los datos de demostración preparados para la entrega.
- Para ejecutar las pruebas e2e en local hace falta Docker en marcha.
- La CI tarda algo más porque arranca la base de datos local.
- Las e2e en modo CI pueden recompilar la app si el `.next` no es un build de e2e.
