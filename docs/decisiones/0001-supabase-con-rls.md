# 0001 · Supabase con Row Level Security

- **Estado:** aceptada
- **Fecha:** 2026-12-03

## Contexto

La app necesita login y una base de datos gratuita. Cada taller solo debe ver sus propios clientes, vehículos y órdenes.

## Decisión

Usar Supabase (Postgres + Auth). Todas las tablas de negocio llevan `workshop_id` y políticas RLS que limitan cada operación al taller del usuario autenticado. El esquema se versiona como migraciones SQL en `supabase/migrations/`.

## Consecuencias

- La clave publicable puede viajar al navegador sin riesgo: sin una política RLS que lo permita, no se lee ni se escribe nada.
- La base de datos es reproducible desde el repositorio; nada se crea a mano en el panel.
- Cada tabla nueva exige su política RLS y su prueba (ver `docs/DIRECTRICES.md`).
