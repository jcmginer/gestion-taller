# Revisión 023 · feature/8-demo-readme · ronda 1

**Veredicto:** RECHAZADO

Ronda 1 del issue #8. Criterios: cuerpo del issue y comentario «Precisión de criterios» (con las condiciones del responsable). He revisado toda la rama (`git diff develop...HEAD`, commits `4b943fa` y `ff6fde0`, sin push).

**Base de datos.** He ejecutado `npm run db:reset` antes de las e2e. Las 10 migraciones se aplican desde cero. La rama no trae ninguna migración nueva.

**Solo Supabase local.** Todo lo he ejecutado contra `http://127.0.0.1:54321`, también la sonda del apartado «Puntos técnicos». No he lanzado nada contra producción.

**Árbol limpio.** Después de todas las ejecuciones, `git status` sale vacío.

## Pruebas automáticas

| Comprobación                                        | Resultado                                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| format:check                                        | ✅                                                                                 |
| lint                                                | ✅ (sin avisos, `--max-warnings=0`)                                                |
| typecheck                                           | ✅                                                                                 |
| test                                                | ✅ (350 pruebas, 17 ficheros)                                                      |
| build                                               | ✅                                                                                 |
| test:e2e (tras `npm run db:reset`, `next dev`)      | ✅ 189/189: 43 × 3 dispositivos (escritorio, Android e iPhone) + 60 de aislamiento |
| test:e2e con `CI=1` (build de producción, 1 worker) | ✅ 6/6 sin reintentos: `demo-seed.spec.ts` (1 × 3) y `demo-seed.db.spec.ts` (3)    |

## Criterios de aceptación

- [x] Usuario de prueba documentado en el README, sin sus credenciales («se entregan aparte, junto con este enlace»).
- [x] Script de semilla con clientes, vehículos y órdenes en todos los estados: 9 clientes, 12 vehículos y 15 órdenes (3 presupuestadas, 2 aceptadas, 2 rechazadas, 3 en taller, 2 listas y 3 entregadas), con sus líneas, kilómetros crecientes por vehículo, fechas en las últimas 5 semanas e historial. Lo comprueban las unitarias y `demo-seed.db.spec.ts`.
- [x] Ningún dato personal real: nombres inventados, teléfonos 790 00 01 NN, matrículas de las series X e Y, emails `@example.com` y CIF/NIF de patrón evidente. Matices en _Observaciones_.
- [x] README final:
  - qué hace la app;
  - enlace a https://gestion-taller-phi.vercel.app;
  - el usuario de prueba;
  - las 4 capturas (panel en escritorio y en móvil, ficha de una orden y presupuesto impreso);
  - los 3 agentes, con enlaces a `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/DIRECTRICES.md`, `docs/AGENTES.md` y `docs/revisiones/`;
  - el arranque en local, con la carga de la demo.

  He comprobado que existen los destinos de todos los enlaces relativos de `README.md`, `docs/PUBLICACION.md` y `docs/ARQUITECTURA.md`, y también el ancla `#criterio-de-los-datos-inventados`.

- [x] **Credenciales fuera del repositorio** (D-08). En el diff no hay ningún email fuera de `example.com`, ninguna clave `sb_secret`/`sb_publishable` ni JWT, ni la referencia del proyecto de producción. `.env.example` lleva solo los nombres, comentados. Las pruebas generan credenciales aleatorias. He abierto las 4 capturas: solo hay datos de la demo, sin email de usuario ni credenciales. Los PNG no llevan metadatos de texto.
- [x] **Seguro por defecto.** Si el destino no es local, se detiene, muestra la URL y exige `--confirmar-destino=<la misma URL>`. Si la URL confirmada no coincide, también se detiene. Probado en las unitarias y en la e2e.
- [x] **Repetible sin duplicar.** La segunda ejecución se detiene con un aviso y los recuentos no cambian.
- [ ] **`--recrear` solo toca al usuario de demo, nunca a otros usuarios.** No se cumple: ver el fallo 1.
- [x] **Prueba automática solo contra local.** Comprueba:
  - el «Taller Demo» con todos sus datos de contacto;
  - órdenes en los 6 estados;
  - el email confirmado;
  - que el usuario entra y el panel muestra los recuentos y las listas (en los 3 dispositivos);
  - que no duplica en una segunda ejecución;
  - que se detiene sin variables de entorno y con una URL no local sin confirmar.
- [x] **`docs/PUBLICACION.md`.** Tiene la comprobación previa del CIF antes de `db:push`, con la consulta correcta: `is_valid_spanish_tax_id` existe desde la migración de clientes. Explica las variables (sin valores), el comando, la confirmación, cómo comprobar el resultado (los recuentos coinciden con los datos) y cómo repetir o borrar.

## Fallos

1. **D-24** · `scripts/demo-seed.ts:247-261` (`main()`: `findUserIdByEmail` y `deleteUser`); creación en `scripts/demo-seed.ts:82`.
   - **Qué pasa.** `--recrear` borra a cualquier usuario cuyo email coincida con `DEMO_USER_EMAIL`, sin comprobar que sea el usuario de demo. El borrado se lleva en cascada su taller y todas sus órdenes, también las entregadas.
   - **Criterio que incumple.** La condición del responsable dice «con una opción explícita lo borra (solo ese usuario, con la cascada) y lo recrea. **Nunca toca otros usuarios**».
   - **Por qué importa.** Contra producción, un error al exportar el email (por ejemplo, el de un taller real o el del administrador) con `--recrear --confirmar-destino=...` borra un taller real con sus documentos. Es justo lo que la decisión de #6 (D-09: los talleres no se borran porque sus órdenes son documentos) quiere evitar.
   - **Por qué la prueba no lo detecta.** `e2e/demo-seed.db.spec.ts:211-234` solo comprueba que sobrevive un usuario con **otro** email, y eso no lo pone a prueba.
   - **Qué se espera:**
     - Al crear el usuario de demo, marcarlo de forma que solo pueda escribir la clave secreta (por ejemplo, `app_metadata: { demo: true }` en `createUser`).
     - Con `--recrear`, borrar solo si el usuario encontrado lleva esa marca. Si no, detenerse sin tocar nada, con un mensaje claro en español: «ese email es de un usuario que no es de demo».
     - Añadir una prueba en `demo-seed.db.spec.ts`: un usuario normal con su taller (`createTestUser` y `createWorkshop`) y `--recrear` con su email. El script tiene que salir con código 1, y el usuario y su taller tienen que seguir intactos.
     - Ajustar `docs/PUBLICACION.md:92` (§2.4). Ahora dice «se busca por `DEMO_USER_EMAIL`».

## Puntos técnicos que pidió revisar el Orquestador

- **Cliente con la clave secreta y después `signInWithPassword`.** Lo he verificado en local con una sonda en el scratchpad, fuera del repositorio, que borra lo que crea. Una vez iniciada la sesión, ese cliente actúa como `authenticated` con RLS:
  - ve 0 talleres, cuando el cliente admin veía otros;
  - `update` sobre `work_order_status_changes` falla con «permission denied»;
  - insertar un taller con otro `owner_id` falla por RLS.

  La afirmación de Develop es correcta en Supabase local. En producción no lo he podido comprobar: no está permitido.

- **Alta directa en `work_orders` con `created_at`, sin `create_work_order`.** Pasa por los mismos triggers que la función de la app:
  - estado inicial;
  - kilómetros (D-30);
  - número y año asignados por el trigger, que ignora `year: 0` y `number: 0` (D-33);
  - alta en el historial con `new.created_at`.

  `create_work_order` solo hace ese mismo `insert`. La e2e comprueba que la numeración es correlativa por fecha de alta. **No incumple D-28 ni D-33.**

- **Cambios de estado y `changed_at` corregido con la clave secreta.** Las transiciones van todas por `change_work_order_status`, con sus comprobaciones (D-28). Las líneas se crean antes de cerrar la orden, así que se respeta el bloqueo de D-29.
  - **Qué corrige.** Después, con la clave secreta, solo actualiza `changed_at` de la fila de ese estado. `(work_order_id, status)` es único, porque no hay ciclos. No cambia ni el estado ni la orden, y ningún trigger impide esa columna al `service_role`.
  - **Por qué no lo marco como fallo.** No lo considero un incumplimiento de D-28, D-29 ni D-33. Está documentado y probado (historial = camino de D-28, en orden, sin fechas futuras, y el alta coincide con `created_at`).
  - **Matiz.** Ver _Observaciones_.
- **`scripts/demo-seed.ts` importa de `e2e/support/local-supabase.ts`.** Funciona y reutiliza la comprobación de URL local (D-17). Ver _Observaciones_.

## Observaciones (no bloquean)

- **Historial fechado con la clave secreta.** La migración de `work_order_status_changes` dice «Lo escriben solo los triggers… nadie lo escribe, cambia ni borra a mano». El script es la primera excepción a esa regla. Es defendible para una demo y está explicado en `docs/PUBLICACION.md`, pero el responsable debería saberlo: en el «Taller Demo», las horas del historial no son las de los cambios reales.
- **`created_at` de las órdenes.** Hoy cualquier usuario autenticado puede enviar `created_at` al crear una orden o una línea por la API, porque tiene permiso de `insert` en todas las columnas. Esa fecha acaba en el historial (alta). No es de este issue: el permiso ya existía y el script solo lo aprovecha. Pero conviene valorarlo en un issue aparte: limitar el `insert` por columnas o forzar `now()` en un trigger.
- **Dependencia de `e2e/support/`.** El script de producción depende de un fichero de soporte de pruebas. Sería más limpio mover `readLocalSupabase` y `assertLocalSupabaseUrl` a `scripts/lib/` o a `src/lib/` y que las e2e los importen de ahí.
- **Teléfonos 790 00 01 NN.** Están fuera de los rangos de móvil (6, 71-74) y de fijo (8, 9), y el criterio está documentado, como pedía el issue. Ni Develop ni yo hemos verificado en línea que el bloque 79x siga sin atribuir en el plan nacional. `docs/PUBLICACION.md` ya recomienda comprobarlo en la CNMC antes de publicar: que lo haga el responsable.
- **Nombres de persona.** Son combinaciones de nombres y apellidos comunes («Lucía Navarro Gil»…): verosímiles y no identifican a nadie concreto, pero no son «claramente» ficticios a simple vista. Las empresas sí lo son («Ejemplo», «Demo»). Creo que cumplen el espíritu del criterio («inventados y verosímiles»). Si el responsable quiere que se vean ficticios sin duda, habría que cambiarlos.
- **Comprobación previa del CIF.** La consulta de §1.1 supone que en producción ya existe `public.workshops`. Si producción aún no tiene ninguna migración aplicada, falla con «relation does not exist». En ese caso no hay talleres que corregir y se puede seguir con `db:push`. Valdría una línea que lo diga.
- **`fitDemoTimeline`.** Si la carga se lanzara en los primeros ~45 minutos del 1 de enero, la pasada hacia delante podría dejar algún instante ligeramente en el futuro. Es irrelevante en la práctica.
