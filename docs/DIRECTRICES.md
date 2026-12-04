# Directrices de calidad

Lo que **Develop tiene que cumplir** y **Testing comprueba** en cada revisión. Un solo incumplimiento significa RECHAZADO. Cada fallo se cita por su código.

## Pruebas automáticas

- **D-01** · `npm run format:check`, `npm run lint` (sin avisos) y `npm run typecheck` pasan sin errores.
- **D-02** · `npm test` pasa entero. No se desactivan ni se marcan como `skip` pruebas existentes.
- **D-03** · `npm run build` termina sin errores.
- **D-04** · `npm run test:e2e` pasa en los tres perfiles: escritorio, Android e iPhone.

## Pruebas que deben existir

- **D-05** · Toda función nueva de `src/lib/` con lógica (cálculos, validaciones, transiciones de estado) tiene pruebas unitarias, incluidos los casos límite (cero, vacío, valores no válidos).
- **D-06** · Todo flujo de usuario nuevo (crear, editar, cambiar de estado...) tiene una prueba e2e que lo recorre de principio a fin.
- **D-07** · Toda tabla nueva tiene una prueba de aislamiento: un taller no puede leer, crear, modificar ni borrar datos de otro.

## Seguridad

- **D-08** · Ninguna clave, contraseña ni token en el código, en las pruebas ni en la documentación. Solo variables de entorno; `.env.example` sin valores reales.
- **D-09** · Toda tabla de negocio tiene RLS activado y políticas para `select`, `insert`, `update` y `delete` limitadas al taller del usuario. Excepción: `workshops` no tiene política ni permiso de `delete`, a propósito: un taller no se puede borrar ni desde la app ni desde la API, porque sus órdenes son documentos que debe conservar (#6).
- **D-10** · Toda Server Action y Route Handler comprueba la sesión en el servidor antes de tocar datos. Ocultar un botón no es seguridad.
- **D-11** · Toda entrada del usuario se valida en el servidor con Zod antes de usarse.
- **D-12** · El código que accede a datos lleva `import "server-only"`. Al cliente solo llegan los campos que la interfaz necesita.

## Datos

- **D-13** · Los cambios de esquema son migraciones nuevas en `supabase/migrations/`. No se edita una migración existente. Las pruebas se ejecutan solo contra Supabase local; nada toca producción.
- **D-14** · Los importes se guardan y calculan en céntimos enteros. Nada de `float` para dinero.
- **D-15** · Las reglas importantes también se imponen en la base de datos (`not null`, `check`, claves únicas), no solo en el formulario.

## Código

- **D-16** · Sin `any`, sin `@ts-ignore`, sin `console.log` olvidados y sin código comentado.
- **D-17** · Sin duplicar: si ya existe un componente o función que hace lo mismo, se reutiliza.
- **D-18** · Los errores se gestionan: ninguna promesa sin `await` o sin manejar, y el usuario ve un mensaje claro en español cuando algo falla.
- **D-19** · Nombres en inglés en el código; textos de la interfaz en español, sin faltas.

## Interfaz y móvil

- **D-20** · Sin scroll horizontal a 360 px de ancho. Las tablas se convierten en tarjetas o se adaptan en móvil.
- **D-21** · Botones y enlaces táctiles de al menos 44 × 44 px.
- **D-22** · Cada lista tiene estado vacío, de carga y de error.
- **D-23** · Formularios accesibles: cada campo con su `<label>`, errores junto al campo y botón deshabilitado mientras se envía.

## Reglas de taller

- **D-26** · La matrícula se guarda normalizada (mayúsculas, sin espacios ni guiones) y es única por taller. Se puede buscar un vehículo por matrícula, completa o parcial, desde la lista de vehículos y al abrir una orden.
- **D-27** · Toda orden y todo presupuesto muestra el IVA desglosado: base imponible, IVA (21 %) y total. Los precios de las líneas se introducen sin IVA.
- **D-28** · Una orden solo cambia de estado por transiciones válidas: presupuestada → aceptada o rechazada; aceptada → en taller; en taller → lista; lista → entregada. Sin saltos. Las transiciones viven en `src/lib/` con sus pruebas.
- **D-29** · Una orden entregada o rechazada no se puede editar, ni ella ni sus líneas. Se impide también en la base de datos, no solo ocultando botones.
- **D-30** · Cada orden registra los kilómetros del vehículo. Si son menos que los últimos registrados, se avisa y se pide confirmación explícita (cambio de cuadro, error de lectura).
- **D-31** · Cada línea es de mano de obra (horas × precio/hora) o de recambio (cantidad × precio por unidad, con referencia opcional). Cantidades y horas mayores que cero.
- **D-32** · El cliente tiene teléfono obligatorio y validado (el taller llama para avisar de que el coche está listo). El email es opcional.
- **D-33** · Las órdenes se numeran de forma correlativa por taller y año (`OR-2026-0001`). Un número no se reutiliza aunque la orden se rechace.

## Alcance y Git

- **D-24** · Se cumplen todos los criterios de aceptación de la tarea, y nada fuera de su alcance.
- **D-25** · Commits con Conventional Commits en español y entrada en `CHANGELOG.md` si cambia algo visible para el usuario.
