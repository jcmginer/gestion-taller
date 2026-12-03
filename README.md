# Gestión Taller

Aplicación de gestión para talleres mecánicos: clientes, vehículos y órdenes de reparación con presupuesto, pensada para usarse en el mostrador y desde el móvil.

## Stack

- **Next.js 16** (App Router) + **TypeScript** estricto + **Tailwind CSS**
- **Supabase**: Postgres, autenticación y Row Level Security por taller
- **Vitest** (lógica de negocio) y **Playwright** (e2e en escritorio, Android e iPhone)
- **GitHub Actions** en cada PR y despliegue en **Vercel**

## Puesta en marcha en local

Requisitos: Node 24 (ver `.nvmrc`).

```bash
npm install
cp .env.example .env.local   # y rellena los valores de Supabase
npm run dev
```

## Scripts

| Script              | Qué hace                                    |
| ------------------- | ------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo                      |
| `npm run build`     | Build de producción                         |
| `npm run lint`      | ESLint sin avisos permitidos                |
| `npm run typecheck` | Comprobación de tipos                       |
| `npm run format`    | Formatea con Prettier                       |
| `npm test`          | Pruebas unitarias                           |
| `npm run test:e2e`  | Pruebas e2e en escritorio, Android e iPhone |

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md)
- [Decisiones](docs/decisiones/)
- [Changelog](CHANGELOG.md)

## Flujo de trabajo

`main` es producción y `develop` integración. Cada cambio entra por PR desde una rama `feature/*` o `fix/*`, con CI en verde. Detalle en [0003](docs/decisiones/0003-flujo-de-ramas.md).
