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

| Tabla                       | Qué guarda                                                    | Relación                  |
| --------------------------- | ------------------------------------------------------------- | ------------------------- |
| `workshops`                 | El taller (uno por usuario) y sus datos de contacto           | `owner_id` → `auth.users` |
| `customers`                 | Clientes del taller                                           | → `workshops`             |
| `vehicles`                  | Vehículos: matrícula, marca, modelo, km                       | → `customers`             |
| `work_orders`               | Órdenes de reparación y su estado                             | → `vehicles`              |
| `work_order_lines`          | Líneas: mano de obra o recambio, cantidad, precio             | → `work_orders`           |
| `work_order_status_changes` | Historial de estados: el alta y cada cambio, con fecha y hora | → `work_orders`           |

Estados de una orden: `quoted` (presupuestada) → `approved` (aceptada) → `in_progress` (en taller) → `ready` (lista) → `delivered` (entregada). También `rejected` (rechazada).

Las transiciones (D-28) están en `src/lib/work-order-status.ts` y también las impone la base de datos (triggers de `work_orders`); la prueba `e2e/work-order-status.db.spec.ts` comprueba que las dos coinciden en todos los pares de estados. El estado solo cambia con la función `change_work_order_status`, que registra cada cambio en `work_order_status_changes`. Una orden entregada o rechazada no se puede modificar, ni ella ni sus líneas (D-29): lo impiden también los triggers.

Los talleres no se pueden borrar, ni desde la app ni desde la API: las órdenes son documentos que el taller tiene que conservar. El rol `authenticated` no tiene permiso de `delete` sobre `workshops` (issue #6). La cascada desde `auth.users` sigue existiendo; solo se usa con la clave de servicio (p. ej. para limpiar los datos de las pruebas e2e).

Importes en céntimos enteros (ver [0002](decisiones/0002-importes-en-centimos.md)).

## Datos de demostración

`npm run demo:seed` (`scripts/demo-seed.ts`) crea el usuario de prueba con la API de administración de Supabase y carga su «Taller Demo» con la sesión de ese usuario, así que pasa por RLS y por los triggers (numeración, kilómetros, transiciones y bloqueo). Los datos y la lógica pura (configuración, calendario) están en `src/lib/demo-seed.ts`, con sus pruebas. Por defecto solo carga en Supabase local; pasos para producción, criterio de los datos inventados y cómo se fechan en las últimas semanas en [PUBLICACION.md](PUBLICACION.md).

## Estructura de carpetas

```
src/
  app/            Rutas (App Router)
  components/     Componentes de interfaz reutilizables
  lib/            Lógica de negocio pura y utilidades (con pruebas unitarias)
  lib/supabase/   Clientes de Supabase para servidor y navegador
supabase/
  migrations/     Esquema y políticas RLS versionados
scripts/          Scripts de mantenimiento (carga de la demo: npm run demo:seed)
e2e/              Pruebas Playwright (escritorio, Android, iPhone)
docs/
  decisiones/     Registro de decisiones de arquitectura
  revisiones/     Informes del agente Testing
  capturas/       Capturas de la app para el README
```
