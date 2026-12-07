# Gestión Taller

Aplicación de gestión para talleres mecánicos: clientes, vehículos y órdenes de reparación con presupuesto, pensada para usarse en el mostrador y desde el móvil.

**Pruébala en producción: https://gestion-taller-phi.vercel.app**

## Usuario de prueba

Existe un usuario de prueba con un taller de demostración, «Taller Demo», cargado con datos inventados: 9 clientes, 12 vehículos y 15 órdenes repartidas por los seis estados en las últimas semanas, para que el panel y los presupuestos impresos se vean con vida.

Sus credenciales (email y contraseña) **se entregan aparte, junto con este enlace**: no están en el repositorio. Cómo se carga la demo y con qué criterio se han inventado los datos (nombres, teléfonos, matrículas...): [Publicación y datos de demostración](docs/PUBLICACION.md).

## Qué hace

- **Clientes:** alta y edición con teléfono obligatorio (para avisar de que el coche está listo), email, NIF/NIE/CIF y notas. Búsqueda por nombre (sin importar tildes) o por teléfono.
- **Vehículos:** de cada cliente, con matrícula única en el taller (se guarda sin espacios ni guiones), marca, modelo, año, bastidor y kilómetros. Búsqueda por matrícula completa o parcial.
- **Órdenes de reparación:** numeradas por taller y año (`OR-2026-0001`), con los kilómetros del vehículo (avisa si son menos que los últimos registrados) y líneas de mano de obra (horas × precio por hora) o de recambio (cantidad × precio). Totales con la base imponible, el IVA (21 %) y el total.
- **Estados:** presupuestada → aceptada o rechazada; aceptada → en taller → lista → entregada. Sin saltos ni vuelta atrás, con historial de fechas. Las órdenes entregadas o rechazadas ya no se pueden modificar. La base de datos impone las mismas reglas que la interfaz.
- **Panel de pendientes:** recuento por estado y listas de presupuestos pendientes de respuesta, coches en taller y coches listos para entregar, con el teléfono del cliente para llamar con un toque.
- **Presupuesto imprimible:** el presupuesto o la orden de reparación en A4, con los datos del taller, listo para imprimir o guardar en PDF desde el navegador.
- **Cada taller ve solo sus datos:** Row Level Security en todas las tablas. No hay registro público: el administrador da de alta a los usuarios.

## Capturas

Hechas sobre los datos de demostración, en local.

| Panel (escritorio)                                          | Panel (móvil)                                                     |
| ----------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Panel de pendientes con la demo](docs/capturas/panel.png) | ![Panel de pendientes en el móvil](docs/capturas/panel-movil.png) |

| Ficha de una orden                                       | Presupuesto impreso                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Ficha de una orden en taller](docs/capturas/orden.png) | ![Presupuesto listo para imprimir](docs/capturas/presupuesto-impreso.png) |

## Cómo se ha hecho: un equipo de tres agentes

La app la ha desarrollado un equipo de tres agentes de Claude Code, cada uno con su papel y sus normas escritas en el repositorio. Detalle y diagrama del bucle en [docs/AGENTES.md](docs/AGENTES.md).

- **Orquestador** ([`CLAUDE.md`](CLAUDE.md)): parte de un issue de GitHub, fija los criterios de aceptación, prepara la rama, encarga el trabajo a Develop y a Testing, y solo abre el PR cuando Testing lo aprueba y la CI está en verde. No escribe código ni aprueba por su cuenta.
- **Develop** ([`.claude/agents/develop.md`](.claude/agents/develop.md)): programa y escribe las pruebas (unitarias, e2e en escritorio, Android e iPhone, y de aislamiento entre talleres), siguiendo sus normas de código.
- **Testing** ([`.claude/agents/testing.md`](.claude/agents/testing.md)): ejecuta todas las pruebas, revisa el diff contra las [directrices de calidad](docs/DIRECTRICES.md) (cada una con su código, `D-01`, `D-02`...) y devuelve `APROBADO` o `RECHAZADO` con la lista de fallos. Un solo incumplimiento es un rechazo. No corrige código.

Si Testing rechaza, el Orquestador pasa los fallos tal cual a Develop y se repite la revisión (hasta 4 rondas; después decide el responsable humano). Cada ronda queda registrada en [docs/revisiones/](docs/revisiones/).

## Stack

- **Next.js 16** (App Router, Cache Components) + **TypeScript** estricto + **Tailwind CSS**
- **Supabase**: Postgres, autenticación y Row Level Security por taller
- **Zod** para validar en el servidor toda entrada del usuario
- **Vitest** (lógica de negocio) y **Playwright** (e2e en escritorio, Android e iPhone)
- **GitHub Actions** en cada PR y despliegue en **Vercel**

## Puesta en marcha en local

Requisitos: Node 24 (ver `.nvmrc`) y Docker (para la base de datos local).

```bash
npm install
npm run db:start             # Supabase local en Docker (aplica las migraciones)
npx supabase status          # URL y clave publicable de Supabase local
cp .env.example .env.local   # y rellena NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

### Datos de demostración en local

Con Supabase local en marcha, carga el «Taller Demo» con un usuario inventado por ti (`--local` toma la URL y la clave de `npx supabase status`):

```bash
export DEMO_USER_EMAIL="<email inventado>"
read -rs DEMO_USER_PASSWORD && export DEMO_USER_PASSWORD   # escribe una contraseña (al menos 8 caracteres)
npm run demo:seed -- --local
```

Entra en http://localhost:3000 con ese email y esa contraseña. Si el usuario ya existe, el script se detiene sin duplicar nada; `--recrear` lo borra (solo a él, con su taller) y lo vuelve a crear. Contra una URL que no sea local se detiene salvo que se confirme el destino: pasos en [docs/PUBLICACION.md](docs/PUBLICACION.md).

### Pruebas

Las e2e necesitan Supabase local en marcha (`npm run db:start`; en local no arranca analytics: Studio no muestra registros). Se detienen si la URL de Supabase no es local, y en modo CI (`CI=1 npm run test:e2e`) solo usan un build hecho contra Supabase local (ver [0004](docs/decisiones/0004-pruebas-con-supabase-local.md)). Por defecto usan 2 trabajadores en local (1 en la CI); se cambia con `E2E_WORKERS=<n>` o con `npm run test:e2e -- --workers=<n>`.

## Usuarios

No hay registro público: el administrador da de alta a cada usuario en Supabase (_Authentication › Users › Add user_, con el email ya confirmado). En el proyecto de producción hay que desactivar también _Allow new users to sign up_ (en local lo hace `supabase/config.jsonc`). Al primer acceso se crea el taller del usuario con valores por defecto.

## Scripts

| Script              | Qué hace                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo                                                                                    |
| `npm run build`     | Build de producción                                                                                       |
| `npm run build:e2e` | Build contra Supabase local para las e2e en modo CI                                                       |
| `npm run demo:seed` | Carga el usuario de prueba y su «Taller Demo» ([detalle](docs/PUBLICACION.md))                            |
| `npm run lint`      | ESLint sin avisos permitidos                                                                              |
| `npm run typecheck` | Comprobación de tipos                                                                                     |
| `npm run format`    | Formatea con Prettier                                                                                     |
| `npm test`          | Pruebas unitarias                                                                                         |
| `npm run test:e2e`  | Pruebas e2e en escritorio, Android e iPhone                                                               |
| `npm run db:start`  | Arranca Supabase local en Docker                                                                          |
| `npm run db:reset`  | Recrea la base local aplicando las migraciones                                                            |
| `npm run db:types`  | Genera los tipos de TypeScript desde el esquema                                                           |
| `npm run db:push`   | Aplica las migraciones al proyecto vinculado, producción (`supabase db push --remote`; solo desde `main`) |

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md)
- [Decisiones](docs/decisiones/)
- [Equipo de agentes](docs/AGENTES.md), [directrices de calidad](docs/DIRECTRICES.md) e [informes de revisión](docs/revisiones/)
- [Publicación y datos de demostración](docs/PUBLICACION.md)
- [Changelog](CHANGELOG.md)

## Flujo de trabajo

`main` es producción y `develop` integración. Cada cambio entra por PR desde una rama `feature/*` o `fix/*`, con CI en verde. Detalle en [0003](docs/decisiones/0003-flujo-de-ramas.md).
