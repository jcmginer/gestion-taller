# Arquitectura

## Visión general

```
Navegador (escritorio / móvil)
        │
        ▼
Next.js 16 (App Router) en Vercel
  ├─ Server Components: lectura de datos
  ├─ Server Actions: escrituras validadas con Zod
  └─ proxy.ts: refresco de sesión y rutas protegidas
        │  @supabase/ssr (cookies)
        ▼
Supabase
  ├─ Auth (email + contraseña)
  └─ Postgres con RLS por taller
```

## Modelo de datos

| Tabla              | Qué guarda                                        | Relación                  |
| ------------------ | ------------------------------------------------- | ------------------------- |
| `workshops`        | El taller (uno por usuario)                       | `owner_id` → `auth.users` |
| `customers`        | Clientes del taller                               | → `workshops`             |
| `vehicles`         | Vehículos: matrícula, marca, modelo, km           | → `customers`             |
| `work_orders`      | Órdenes de reparación y su estado                 | → `vehicles`              |
| `work_order_lines` | Líneas: mano de obra o recambio, cantidad, precio | → `work_orders`           |

Estados de una orden: `quoted` (presupuestada) → `approved` (aceptada) → `in_progress` (en taller) → `ready` (lista) → `delivered` (entregada). También `rejected` (rechazada).

Importes en céntimos enteros (ver [0002](decisiones/0002-importes-en-centimos.md)).

## Estructura de carpetas

```
src/
  app/            Rutas (App Router)
  components/     Componentes de interfaz reutilizables
  lib/            Lógica de negocio pura y utilidades (con pruebas unitarias)
  lib/supabase/   Clientes de Supabase para servidor y navegador
supabase/
  migrations/     Esquema y políticas RLS versionados
e2e/              Pruebas Playwright (escritorio, Android, iPhone)
docs/
  decisiones/     Registro de decisiones de arquitectura
  revisiones/     Informes del agente Testing
```
