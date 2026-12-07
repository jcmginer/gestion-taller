# Revisión 026 · chore/v0.1.0 · ronda 2

**Veredicto:** APROBADO

Revisada toda la rama respecto a `develop` (`74a74b2`, `e7df8c4` y el nuevo `92407d3 fix: db:push aplica las migraciones al proyecto vinculado con --remote`).

## Pruebas automáticas

| Comprobación | Resultado                                                                  |
| ------------ | -------------------------------------------------------------------------- |
| format:check | ✅                                                                         |
| lint         | ✅ (0 avisos)                                                              |
| typecheck    | ✅                                                                         |
| test         | ✅ (355 pruebas, 17 ficheros)                                              |
| build        | ✅                                                                         |
| test:e2e     | No ejecutado (no pedido en esta ronda; el commit no toca código de la app) |

## Criterios de aceptación

- [x] `package.json`: `db:push` es `supabase db push --remote` (`npm pkg get scripts.db:push` → `"supabase db push --remote"`).
- [x] Lo escrito sobre la CLI es exacto. `npx supabase --version` → `3.5.0` (fijada en `package.json` y `package-lock.json`). `npx supabase db push --help`: «TARGET: Local by default. Pass --remote for the linked project»; `--dry-run` «Print the migrations that would be applied, but don't actually apply them»; `--password, -p` «Database password for the project selected with --remote».
- [x] `npm run db:push -- --dry-run` ejecuta `supabase db push --remote --dry-run`: npm añade al final del script los argumentos que van tras `--`. `--remote` solo toma valor con `=` (`--remote[=<ref|branch|url>]`), así que `--dry-run` no se interpreta como su valor. (No se ha ejecutado, como se pidió.)
- [x] Ningún sitio vigente cita el comando de forma incorrecta. `grep -rn "db:push\|db push"` (sin `docs/revisiones/`, `node_modules`, `.next`): `README.md:101`, `package.json:22`, `docs/PUBLICACION.md:15,24,25,36,41,47`, `docs/decisiones/0004…:19,67`, `.claude/agents/develop.md:38` y un comentario de `supabase/config.jsonc:70`; todos correctos.
- [x] `docs/PUBLICACION.md` sigue siendo ejecutable en orden contra producción: `link` → comprobación del CIF (1.1) → `--dry-run` opcional → `npm run db:push` → registro desactivado (1.3) → demo (2). Las referencias a `db:push` en 1.1 siguen valiendo con el nuevo script.
- [x] Decisión 0004: la nota fechada no reescribe la decisión, la línea 19 remite a ella y lo que cuenta es correcto (con el script antiguo las migraciones habrían ido a la base local, no a producción).
- [x] `CHANGELOG.md` `[0.1.0]`: sin cambios respecto a la ronda 1; encabezado, fecha y enlaces de comparación correctos.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **Sin entrada en CHANGELOG: de acuerdo.** `db:push` es una herramienta del responsable para publicar, no cambia nada que vea el usuario de la app (D-25), y el comportamiento erróneo nunca llegó a aplicarse en producción. Si se quisiera dejar rastro, podría ir en «Corregido», pero D-25 no lo exige.
- **Aviso de `--password` incompleto** (`docs/PUBLICACION.md:50`). Dice que la contraseña «se le puede pasar con `--password`» y a la vez que no se escriba en el comando, sin dar la alternativa. Según la ayuda, sin `--password` la CLI usa el token de acceso (permiso `database_write`), así que `npm run db:push` funciona tal cual tras `supabase login` y `link`. Sería más claro decir eso, o indicar cómo pasarla sin que quede en el historial (por ejemplo, con una variable de entorno leída con `read -rs`, como en §2.1, si la CLI 3.5.0 la admite; no lo he comprobado).
- **Confirmación interactiva.** La ayuda indica que en cambios sobre proyectos alojados la CLI solo acepta `--yes` o `SUPABASE_YES` para saltarse la confirmación, así que `npm run db:push` probablemente pedirá confirmar. Es lo deseable; se podría avisar en §1.2 para que el responsable no se sorprenda.
- **e2e.** No se han ejecutado en esta ronda; la ronda 1 las cubrió y `92407d3` solo toca documentación y el script `db:push`, que no usan las pruebas.
- Siguen vigentes las observaciones de la ronda 1 (issues sin cerrar al fusionar en `main`, orden en «Cambiado», «Cambiado»/«Corregido» en una primera versión).
