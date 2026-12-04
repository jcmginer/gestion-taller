# Gestión Taller

Aplicación de gestión para talleres mecánicos: clientes, vehículos y órdenes de reparación con presupuesto, pensada para usarse en el mostrador y desde el móvil.

## Stack

- **Next.js 16** (App Router) + **TypeScript** estricto + **Tailwind CSS**
- **Supabase**: Postgres, autenticación y Row Level Security por taller
- **Vitest** (lógica de negocio) y **Playwright** (e2e en escritorio, Android e iPhone)
- **GitHub Actions** en cada PR y despliegue en **Vercel**

## Puesta en marcha en local

Requisitos: Node 24 (ver `.nvmrc`) y Docker (para la base de datos local de pruebas).

```bash
npm install
cp .env.example .env.local   # y rellena los valores de Supabase
npm run dev
```

Para las pruebas e2e, arranca antes Supabase local con `npm run db:start` (en local no arranca analytics: Studio no muestra registros). Las e2e se detienen si la URL de Supabase no es local, y en modo CI (`CI=1 npm run test:e2e`) solo usan un build hecho contra Supabase local (ver [0004](docs/decisiones/0004-pruebas-con-supabase-local.md)). Por defecto usan 2 trabajadores en local (1 en la CI); se cambia con `E2E_WORKERS=<n>` o con `npm run test:e2e -- --workers=<n>`.

## Usuarios

No hay registro público: el administrador da de alta a cada usuario en Supabase (_Authentication › Users › Add user_, con el email ya confirmado). En el proyecto de producción hay que desactivar también _Allow new users to sign up_ (en local lo hace `supabase/config.jsonc`). Al primer acceso se crea el taller del usuario con valores por defecto.

## Scripts

| Script              | Qué hace                                                |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo                                  |
| `npm run build`     | Build de producción                                     |
| `npm run build:e2e` | Build contra Supabase local para las e2e en modo CI     |
| `npm run lint`      | ESLint sin avisos permitidos                            |
| `npm run typecheck` | Comprobación de tipos                                   |
| `npm run format`    | Formatea con Prettier                                   |
| `npm test`          | Pruebas unitarias                                       |
| `npm run test:e2e`  | Pruebas e2e en escritorio, Android e iPhone             |
| `npm run db:start`  | Arranca Supabase local en Docker                        |
| `npm run db:reset`  | Recrea la base local aplicando las migraciones          |
| `npm run db:types`  | Genera los tipos de TypeScript desde el esquema         |
| `npm run db:push`   | Aplica las migraciones a producción (solo desde `main`) |

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md)
- [Decisiones](docs/decisiones/)
- [Changelog](CHANGELOG.md)

## Flujo de trabajo

`main` es producción y `develop` integración. Cada cambio entra por PR desde una rama `feature/*` o `fix/*`, con CI en verde. Detalle en [0003](docs/decisiones/0003-flujo-de-ramas.md).
