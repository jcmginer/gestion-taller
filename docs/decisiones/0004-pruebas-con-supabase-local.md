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
- Las migraciones se aplican a producción a mano y de forma explícita (`npm run db:push`), solo desde `main`. Ver la nota del 2026-12-04.

## Cómo ejecutar las e2e

```bash
npm run db:start          # Supabase local en Docker
npm run test:e2e          # modo normal: next dev contra Supabase local
CI=1 npm run test:e2e     # modo CI: recompila contra Supabase local si hace falta y usa next start
```

### Trabajadores en paralelo

Por defecto las e2e usan **2 trabajadores en local y 1 en la CI**. Cada prueba crea, autentica y borra usuarios en Supabase local, que corre en una máquina virtual de Docker con pocos recursos (Colima arranca con 2 CPU y 2 GiB).

Medido en el issue #20 (82 pruebas por ejecución completa):

- **Con analytics activado** (el valor de fábrica de la CLI), el contenedor de Logflare se quedaba sin memoria y se reiniciaba más o menos cada minuto. Mientras arrancaba, la máquina virtual se quedaba sin memoria y aparecían fallos por tiempo: errores `57014` de Postgres, «Processing this request timed out» de Supabase Auth y esperas de 5 s agotadas. Con 2, 3 o 4 trabajadores falló 1 de cada 3 ejecuciones; con 1, 2 de 16.
- **Con analytics desactivado** (ver más abajo), la máquina virtual queda con más de 500 MB libres y una carga por debajo de 1. Las 9 ejecuciones de prueba pasaron enteras: 3 con 1 trabajador (unos 103 s), 3 con 2 (unos 57 s) y 3 con 4 (unos 41 s).

Se eligen 2 trabajadores porque la suite tarda menos de un minuto y queda margen para máquinas más justas o con otras tareas en marcha. Con 4 la presión de CPU en la máquina virtual es más del doble para ahorrar unos 16 s. Con 2 trabajadores, 5 ejecuciones completas seguidas pasaron enteras, en unos 58 s cada una.

#### Analytics desactivado en local

`supabase/config.jsonc` lleva `"analytics": { "enabled": false }`, así que `npm run db:start` no arranca ni `analytics` (Logflare) ni `vector`, que depende de él. Nada del proyecto lo usa: no hay Edge Functions ni consultas a registros. Lo único que se pierde en local es la sección de registros (Logs) de Studio; las tablas, el editor SQL, Auth y la API funcionan igual. La CI ya excluía estos servicios con `--exclude` y no cambia.

Para cambiarlo sin tocar el código:

```bash
E2E_WORKERS=3 npm run test:e2e        # variable de entorno: entero mayor o igual que 1
npm run test:e2e -- --workers=3       # opción de Playwright; tiene prioridad sobre la variable
```

Si `E2E_WORKERS` no es un entero mayor o igual que 1, las e2e se detienen con un error que lo explica. La lógica está en `resolveE2eWorkers` (`src/lib/e2e-workers.ts`).

`npm run build:e2e` ejecuta TypeScript directamente con Node, por eso el proyecto pide Node 22.18 o posterior (o 23.6 o posterior en la rama 23), según `engines` de `package.json`.

En modo CI en local no hace falta compilar antes: si el `.next` no lo hizo `npm run build:e2e`, las e2e lo rehacen (tarda un par de minutos más). Para preparar el build a mano: `npm run build:e2e`. Después de unas e2e en modo CI, el `.next` apunta a Supabase local; para desplegar o probar con producción, vuelve a ejecutar `npm run build`.

## Consecuencias

- Producción solo contiene los datos de demostración preparados para la entrega.
- Para ejecutar las pruebas e2e en local hace falta Docker en marcha.
- La CI tarda algo más porque arranca la base de datos local.
- En local, Studio no muestra registros (Logs) porque analytics está desactivado; si hace falta para depurar, se puede activar temporalmente en `supabase/config.jsonc`.
- Las e2e en modo CI pueden recompilar la app si el `.next` no es un build de e2e.

## Nota (2026-12-04)

Con la CLI de Supabase 3.5.0, `supabase db push` aplica las migraciones a la base **local** por defecto; para el proyecto vinculado hace falta `--remote`. El script `db:push` era `supabase db push`, así que no habría tocado producción. Desde esta fecha es `supabase db push --remote`: `npm run db:push` aplica las migraciones al proyecto vinculado con `npx supabase link`, que es el de producción. La decisión no cambia. Pasos en [`docs/PUBLICACION.md`](../PUBLICACION.md).
