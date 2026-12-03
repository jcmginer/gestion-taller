# 0003 · Flujo de ramas y publicación

- **Estado:** aceptada
- **Fecha:** 2026-12-03

## Decisión

- `main`: producción. Solo recibe PRs desde `develop` en cada versión. Vercel publica desde aquí.
- `develop`: integración. Recibe PRs desde ramas de trabajo.
- Ramas de trabajo: `feature/<issue>-<tema>`, `fix/<issue>-<tema>`, `chore/<tema>`, siempre desde `develop`.
- Commits con [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/): `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `ci`.
- Ningún PR se fusiona sin CI en verde y sin la aprobación del agente Testing.
- Cada versión se etiqueta (`v0.1.0`) y se anota en `CHANGELOG.md`.
