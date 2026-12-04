# Revisión 024 · feature/8-demo-readme · ronda 2

**Veredicto:** APROBADO

Ronda 2 del issue #8. Criterios: cuerpo del issue y comentario «Precisión de criterios» (con las condiciones del responsable). He revisado de nuevo toda la rama (`git diff develop...HEAD`, commits `4b943fa`, `ff6fde0`, `05d581c`, `bcb066e` y `0b2325e`, sin push), no solo la corrección del fallo de la ronda 1.

**Solo Supabase local.** Todo lo he ejecutado contra Supabase local (`127.0.0.1:54321` y `127.0.0.1:54322`), también la simulación de `db push` del apartado «Comprobación del CIF». El proyecto de la CLI está vinculado a producción, así que el `db push` lo he lanzado siempre con `--db-url` apuntando a la base local, nunca sin destino explícito. No he lanzado nada contra producción.

**Base de datos.** Tras la simulación he ejecutado `npm run db:reset` antes de las e2e: las 10 migraciones se aplican desde cero. La rama no trae migraciones nuevas.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío (salvo este informe).

## Pruebas automáticas

| Comprobación                                        | Resultado                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| format:check                                        | ✅                                                                              |
| lint                                                | ✅ (sin avisos, `--max-warnings=0`)                                             |
| typecheck                                           | ✅                                                                              |
| test                                                | ✅ (355 pruebas, 17 ficheros)                                                   |
| build                                               | ✅                                                                              |
| test:e2e (tras `npm run db:reset`, `next dev`)      | ✅ 190/190: 43 × 3 dispositivos (escritorio, Android e iPhone) + 61 de la base  |
| test:e2e con `CI=1` (build de producción, 1 worker) | ✅ 7/7 sin reintentos: `demo-seed.spec.ts` (1 × 3) y `demo-seed.db.spec.ts` (4) |

## Criterios de aceptación

- [x] **Script de carga** con la API de administración, email confirmado y «Taller Demo» con todos los datos de contacto, inventados.
- [x] **Credenciales fuera del repositorio** (D-08). En el diff no hay claves `sb_secret`/`sb_publishable` reales, JWT, referencia del proyecto de producción ni emails fuera de `example.com`. `.env.example` solo lleva los nombres, comentados. Las pruebas generan credenciales aleatorias.
- [x] **Datos inventados y verosímiles:** 9 clientes, 12 vehículos y 15 órdenes en los seis estados, con líneas, kilómetros crecientes, fechas en las últimas semanas e historial que sigue D-28. Lo comprueban las unitarias y `demo-seed.db.spec.ts`.
- [x] **Seguro por defecto:** contra un destino no local se detiene, muestra la URL y exige `--confirmar-destino=<la misma URL>`.
- [x] **Repetible sin duplicar.** La segunda ejecución se detiene con un aviso y los recuentos no cambian.
- [x] **`--recrear` solo toca al usuario de demo, nunca a otros usuarios** (fallo 1 de la ronda 1, corregido):
  - `createDemoUser` marca al usuario con `app_metadata: { demo: true }` (`DEMO_USER_MARK`), que solo puede escribir la clave secreta.
  - `decideExistingUser` (`src/lib/demo-seed.ts`) solo devuelve `recreate` si el usuario lleva la marca. Si no la lleva, se detiene con «Ya existe un usuario con ese email y no es el usuario de demo: no se toca», con o sin `--recrear`.
  - Unitarias de `isDemoUser` (valores `true`, `"true"`, `1`, `false`, `{}`, `null`, `undefined`, texto) y de las cuatro ramas de `decideExistingUser` (D-05).
  - E2E nueva (`e2e/demo-seed.db.spec.ts:245`): un usuario real con su taller y un cliente. Con su email, sin flag, con `--recrear` y con `--local --recrear`, el script sale con código 1 y el usuario, su `app_metadata`, su contraseña, su taller y sus recuentos siguen intactos. La e2e principal comprueba además que el usuario de demo lleva la marca.
- [x] **Prueba automática solo contra local**, con todos los puntos que pide el issue (taller con contacto, 6 estados, entrada y panel, sin duplicar, sin variables y con URL no local sin confirmar).
- [x] **`docs/PUBLICACION.md`.** Variables sin valores, comando, confirmación, comprobación del resultado y cómo repetir o borrar. §2.4 ya explica la marca y el caso del email de un usuario real. La comprobación previa del CIF es correcta: ver el apartado siguiente.
- [x] **README final:** qué hace la app, enlace a producción, usuario de prueba con credenciales aparte, 4 capturas, los 3 agentes con sus enlaces y el arranque en local con la carga de la demo.

## Comprobación del CIF (§1.1): verificada en local

El Orquestador pidió valorar el caso nuevo: «si `public.is_valid_spanish_tax_id` no existe, seguir con `db:push`; si algún CIF no cumple, el push se detendrá en la migración del CIF sin aplicarla». Lo he reproducido en la base local:

1. `npx supabase db reset --local --version 20261203163801`: solo la migración de talleres. `public.workshops` ya tiene `tax_id` con la regla antigua (`workshops_tax_id_format`, solo formato).
2. Inserto un taller de prueba con `B12345678`: cumple el formato, pero el control está mal.
3. La consulta de §1.1 falla con `function public.is_valid_spanish_tax_id(text) does not exist`, el error que documenta.
4. `supabase db push` (con `--db-url` local) aplica de una en una las 8 migraciones siguientes y falla en `20261204104923_workshop_tax_id_valid.sql` con `check constraint "workshops_tax_id_valid" ... is violated by some row`.
5. Resultado: `schema_migrations` tiene 9 versiones; la del CIF no está. El taller conserva `workshops_tax_id_format` y no tiene `workshops_tax_id_valid`. Las tablas nuevas (`work_orders`...) sí están creadas. **Cada migración se aplica en su propia transacción: las anteriores quedan aplicadas y la que falla no deja nada a medias.**
6. La consulta de §1.1 ya funciona y devuelve el taller. Tras vaciar el CIF, un segundo `db push` aplica solo la del CIF y termina bien.

La instrucción es correcta y segura. La migración del CIF es la última, así que no retiene ninguna otra. El caso `relation "public.workshops" does not exist` también es correcto: sin la primera migración no hay talleres.

## Fallos

Ninguno.

## Observaciones (no bloquean)

- **§1.1, caso «la función no existe».** Dice «aplica antes esa migración», pero en realidad se aplican todas las anteriores a la del CIF (8 si solo estaba la de talleres). Verificado: es lo correcto y no deja producción en un estado roto. Aun así, valdría una frase que lo diga, y que `db:push` termina con error. Así el responsable no se asusta al ver el fallo ni cree que no se aplicó nada.
- **Mensaje del caso «la función no existe».** El texto dice «hay talleres, pero falta la migración de clientes». En rigor, lo que indica es que existe la tabla `workshops` (puede estar vacía) y falta la de clientes. La acción (seguir con `db:push`) es la misma, así que no cambia nada.
- **CHANGELOG y README** dicen que `--recrear` borra «solo a él». No mencionan que un usuario real con el email de demo nunca se toca. Es exacto, pero podría añadirse.
- **`--recrear` y la marca.** La protección depende de que nadie más ponga `app_metadata.demo = true` con la clave secreta. Hoy nada en la app lo hace. Si algún día se usa ese campo para otra cosa, habrá que revisarlo.
- Siguen en pie las observaciones de la ronda 1 que no eran fallos: historial fechado con la clave secreta; permiso de `insert` sobre `created_at`, para un issue aparte; dependencia del script de `e2e/support/local-supabase.ts`; bloque telefónico 790 pendiente de comprobar en la CNMC; nombres de persona verosímiles; `fitDemoTimeline` los primeros minutos del 1 de enero.
