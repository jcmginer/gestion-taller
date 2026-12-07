# Publicación y datos de demostración

Pasos para el responsable humano al publicar una versión en producción (proyecto de Supabase de producción y https://gestion-taller-phi.vercel.app). Nada de esto lo ejecutan los agentes ni las pruebas: ellos trabajan solo contra Supabase local ([0004](decisiones/0004-pruebas-con-supabase-local.md)).

Ningún valor real (URL del proyecto, claves, email o contraseña) se escribe en este documento ni en el repositorio: se exportan en la terminal en el momento de usarlos.

## 1. Migraciones

Desde `main` actualizada, con la CLI de Supabase vinculada al proyecto de producción (`npx supabase link`).

### 1.1 Comprobación previa del CIF de los talleres

La migración `supabase/migrations/20261204104923_workshop_tax_id_valid.sql` cambia la regla del CIF/NIF del taller: deja de bastar con 9 letras o cifras y pasa a exigir que el control sea correcto. Si algún taller de producción tiene un CIF que no la cumple, la migración falla (y no cambia nada).

Antes de `db:push`, en **Supabase › SQL Editor** del proyecto de producción:

```sql
select id, name, tax_id
from public.workshops
where tax_id is not null and not public.is_valid_spanish_tax_id(tax_id);
```

- **Sin filas:** se puede seguir.
- **Error `relation "public.workshops" does not exist`:** producción aún no tiene talleres (no se ha aplicado ninguna migración), así que ningún CIF puede incumplir la regla: se puede seguir con `db:push`.
- **Error `function public.is_valid_spanish_tax_id(text) does not exist`:** existe la tabla de talleres, pero falta la migración de clientes, que trae esa función. Sigue con `db:push`: aplica una a una, cada una en su propia transacción, todas las migraciones anteriores a la del CIF (también la de clientes). Si algún CIF no tiene el control correcto, `db:push` **termina con error** en la del CIF: esa no se aplica ni deja nada a medias, pero las anteriores **sí quedan aplicadas**. En ese caso, repite la consulta de arriba (ya funcionará), corrige o vacía esos CIF y vuelve a lanzar `db:push`, que aplicará solo la que falta.
- **Con filas:** corrige cada CIF con el valor bueno, o vacíalo si no se conoce, y repite la consulta hasta que no devuelva nada:

  ```sql
  update public.workshops set tax_id = null where id = '<id de la fila>';
  ```

  El taller podrá volver a escribirlo en «Ajustes del taller», donde ya se comprueba el control.

### 1.2 Aplicar las migraciones

`npm run db:push` ejecuta `supabase db push --remote`: aplica las migraciones pendientes al proyecto vinculado con `npx supabase link`, que es el de producción. Sin `--remote`, la CLI de Supabase (3.5.0, la del proyecto) las aplicaría a la base local.

Para ver antes qué migraciones aplicaría, sin aplicarlas:

```bash
npm run db:push -- --dry-run
```

Y para aplicarlas:

```bash
npm run db:push
```

La contraseña de la base de datos del proyecto se le puede pasar con `--password` (`-p`); no la escribas en el comando, porque quedaría en el historial de la terminal.

### 1.3 Registro público desactivado

En **Authentication › Sign In / Providers**, _Allow new users to sign up_ tiene que estar desactivado (en local lo hace `supabase/config.jsonc`). Los usuarios los crea el administrador.

## 2. Carga de la demo (`npm run demo:seed`)

Crea el usuario de prueba (con el email ya confirmado) y su «Taller Demo» con 9 clientes, 12 vehículos y 15 órdenes en los seis estados, todo inventado (ver [criterio](#criterio-de-los-datos-inventados)).

### 2.1 Variables

| Variable              | Qué es                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`        | URL del proyecto (_Project Settings › Data API_)                                                       |
| `SUPABASE_SECRET_KEY` | Clave secreta (_Project Settings › API Keys › Secret keys_). Se salta RLS: nunca se guarda en ficheros |
| `DEMO_USER_EMAIL`     | Email del usuario de prueba                                                                            |
| `DEMO_USER_PASSWORD`  | Contraseña del usuario de prueba (al menos 8 caracteres)                                               |

Se exportan solo en la terminal de la carga. Con `read -rs` la clave y la contraseña no se ven en pantalla ni quedan en el historial:

```bash
export SUPABASE_URL="https://<ref-del-proyecto>.supabase.co"
read -rs SUPABASE_SECRET_KEY && export SUPABASE_SECRET_KEY
export DEMO_USER_EMAIL="<email del usuario de prueba>"
read -rs DEMO_USER_PASSWORD && export DEMO_USER_PASSWORD
```

### 2.2 Comprobar el destino y confirmarlo

Primero sin confirmar: el script no toca nada, muestra a qué URL apunta y cómo confirmarla.

```bash
npm run demo:seed
# Carga detenida: el destino no es Supabase local, es https://<ref-del-proyecto>.supabase.co.
# Si de verdad quieres cargar la demo ahí, repite el comando añadiendo:
#   --confirmar-destino=https://<ref-del-proyecto>.supabase.co
```

Si la URL es la del proyecto de producción, repite con la confirmación (la misma URL; si no coincide con `SUPABASE_URL`, se detiene):

```bash
npm run demo:seed -- --confirmar-destino=https://<ref-del-proyecto>.supabase.co
```

Al terminar muestra el resumen («Taller Demo» cargado: 9 clientes, 12 vehículos y 15 órdenes...). No muestra ni el email ni la contraseña.

### 2.3 Comprobar el resultado

1. Entra en https://gestion-taller-phi.vercel.app con el usuario de prueba.
2. Arriba sale «Taller Demo». El panel muestra 3 presupuestadas, 2 aceptadas, 2 rechazadas, 3 en taller, 2 listas y 3 entregadas, con sus listas de presupuestos pendientes, coches en taller y listos para entregar.
3. Abre una orden presupuestada e «Imprimir / Guardar PDF»: el presupuesto sale con los datos de contacto del taller.

### 2.4 Repetir o borrar

- **Repetir:** si el usuario de demo ya existe, el script se detiene con un aviso y no duplica nada.
- **Email de un usuario real:** si `DEMO_USER_EMAIL` es de un usuario que no es el de demo (sin la marca), el script se detiene sin tocarlo, con o sin `--recrear`: ni lo borra ni le carga datos. Usa un email que no sea de nadie.
- **Recrear:** `--recrear` borra el usuario de demo y, en cascada, su taller y todos sus datos; después lo vuelve a crear. Solo borra al usuario con el email de `DEMO_USER_EMAIL` si lleva la marca de usuario de demo (`app_metadata.demo = true`), que pone el script al crearlo y que solo se puede escribir con la clave secreta. Útil para refrescar las fechas antes de una evaluación, o si una carga se quedó a medias:

  ```bash
  npm run demo:seed -- --recrear --confirmar-destino=https://<ref-del-proyecto>.supabase.co
  ```

- **Borrar sin recrear:** en **Authentication › Users**, borra el usuario de prueba; su taller y sus datos se borran en cascada.

### 2.5 Al terminar

```bash
unset SUPABASE_URL SUPABASE_SECRET_KEY DEMO_USER_EMAIL DEMO_USER_PASSWORD
```

Las credenciales del usuario de prueba se entregan al evaluador aparte, junto con el enlace; nunca en el repositorio.

## En local

Con Supabase local en marcha (`npm run db:start`), `--local` toma la URL y la clave secreta de `npx supabase status` y solo hacen falta el email y la contraseña:

```bash
export DEMO_USER_EMAIL="<email inventado>"
read -rs DEMO_USER_PASSWORD && export DEMO_USER_PASSWORD
npm run demo:seed -- --local
```

Contra una URL local (`localhost`, `127.0.0.1` o `::1`) no hace falta confirmar nada. Las pruebas (`e2e/demo-seed.db.spec.ts` y `e2e/demo-seed.spec.ts`) ejecutan el script contra Supabase local con credenciales generadas en cada prueba.

## Cómo carga los datos

- Todo se escribe con la **sesión del propio usuario de demo**, así que pasa por RLS y por las reglas de la base de datos: la numeración correlativa (D-33), la comprobación de kilómetros (D-30), las transiciones de estado con `change_work_order_status`, como la app (D-28), y el bloqueo de las órdenes entregadas y rechazadas (D-29: por eso las líneas se crean antes de cerrar la orden).
- **Fechas en las últimas semanas.** Las órdenes se reparten en las cinco semanas anteriores a la carga y se crean por orden de fecha, así que el número sigue al calendario y cada orden de un vehículo lleva más kilómetros que la anterior. La fecha de alta (`created_at`) y la de las líneas se envían al crearlas (el usuario tiene permiso de alta en esas columnas) y el trigger registra el alta en el historial con esa fecha. Los cambios de estado, en cambio, el trigger los registra siempre con la hora actual, y el historial solo lo escriben los triggers. Para que el historial cuente la misma historia que las fechas, tras cada cambio de estado (hecho por la función de la app, con todas sus comprobaciones) el script corrige con la clave secreta **solo la fecha** de esa fila de `work_order_status_changes`; el estado y el orden no se tocan.
- Las fechas nunca quedan en el futuro ni antes del 1 de enero del año en curso: el número de la orden lleva el año en que se crea (`OR-2026-0001`), y una orden fechada en diciembre con número del año siguiente no cuadraría. Si se carga a primeros de año, las órdenes más antiguas se juntan el 1 de enero.

## Criterio de los datos inventados

No hay datos de personas, vehículos ni teléfonos reales. Los datos viven en `src/lib/demo-seed.ts` y sus pruebas (`src/lib/demo-seed.test.ts`) comprueban este criterio y que todo pasa las mismas validaciones que los formularios.

- **Nombres:** combinaciones inventadas de nombres y apellidos muy comunes, que no identifican a nadie; las empresas llevan «Ejemplo» o «Demo» en el nombre.
- **Teléfonos:** todos con la forma 790 00 01 NN (el del taller, 790 00 01 00). En España no hay una numeración reservada para ficción, así que se usa un bloque fuera de los rangos de abonado: el plan nacional de numeración da a los móviles el 6 y el 71 a 74, y a los fijos el 8 y el 9; el bloque tiene además un patrón evidentemente artificial. Antes de publicar se puede comprobar en el buscador de numeración de la CNMC que el bloque 790 sigue sin asignar.
- **Matrículas:** formato actual (4 cifras y 3 consonantes) con series que empiezan por X o Y. La DGT asigna las series por orden alfabético y aún va muy por detrás, así que no corresponden a ningún vehículo matriculado.
- **Emails:** todos en el dominio reservado `example.com`.
- **CIF/NIF:** valores de ejemplo con patrón evidente y control válido (`B12345674` el del taller; `B11111119`, `B00000000`, `12345678Z` y `00000000T` los de los clientes).
- **Dirección del taller:** «Polígono Industrial Ejemplo, nave 7, 46000 Valencia» (el 46000 no es un código postal de reparto: los de Valencia capital van del 46001 en adelante).
