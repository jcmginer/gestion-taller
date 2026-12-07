# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y versionado [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

## [0.1.0] - 2026-12-04

### Añadido

- Base del proyecto: Next.js 16, TypeScript estricto, Tailwind, Prettier y ESLint.
- Pruebas: Vitest (lógica) y Playwright (escritorio, Android e iPhone).
- CI en GitHub Actions para cada PR.
- Inicio y cierre de sesión con email y contraseña, con mensajes de error en español. Sin registro público: los usuarios los da de alta el administrador (#1).
- Taller del usuario, creado automáticamente en el primer acceso y visible solo para su dueño (#1).
- Rutas privadas: sin sesión se redirige a `/login` (#1).
- Navegación en móvil y escritorio: Panel, Clientes, Vehículos y Órdenes (#1).
- Clientes: alta y edición con nombre, teléfono obligatorio, email, NIF/NIE/CIF y notas. El teléfono se acepta con o sin +34 y con espacios, guiones o puntos; email y NIF se comprueban si se rellenan, y cada error se muestra junto a su campo (#2).
- Lista de clientes con búsqueda por nombre o teléfono, también parciales. La búsqueda queda en la dirección de la página para compartirla o volver atrás. En el móvil se ve en tarjetas (#2).
- Ficha del cliente con sus datos, el teléfono listo para llamar, enlace para editar y un apartado de vehículos (#2).
- Vehículos: alta desde la ficha del cliente («Añadir vehículo») y edición, con matrícula, marca y modelo obligatorios y año, bastidor (VIN) y último kilometraje opcionales. La matrícula se acepta en minúsculas y con espacios o guiones, se guarda en mayúsculas y sin separadores, admite matrículas antiguas, históricas o extranjeras y no se puede repetir en el mismo taller (#3).
- La ficha del cliente lista sus vehículos (#3).
- Lista de vehículos con búsqueda por matrícula, completa o parcial, sin importar mayúsculas, espacios ni guiones. Cada resultado muestra la matrícula, la marca y el modelo y el cliente. En el móvil se ve en tarjetas (#3).
- Ficha del vehículo con sus datos, su cliente (con enlace y teléfono) y un apartado de historial de órdenes (#3).
- Órdenes de reparación: se abren desde la ficha del vehículo («Nueva orden») o desde «Órdenes», buscando el vehículo por su matrícula completa o parcial. Cada orden lleva la avería y los kilómetros, nace «presupuestada» y recibe un número correlativo por taller y año (`OR-2026-0001`) que no se reutiliza nunca (#4).
- Aviso de kilómetros: si son menos que los últimos registrados del vehículo, hay que confirmarlo con una casilla (cambio de cuadro, error de lectura). Al abrir la orden, el vehículo queda con esos kilómetros (#4).
- Líneas de la orden: mano de obra (horas × precio por hora) o recambio (cantidad × precio por unidad, con referencia opcional). Horas y cantidades admiten hasta 2 decimales, con coma o con punto (0,5 h, 4,5 L). Se pueden añadir, editar y borrar (#4).
- Totales de la orden con el IVA desglosado: base imponible, IVA (21 %) y total. Cada línea se redondea al céntimo y el IVA se calcula una sola vez sobre la base (#4).
- Lista de órdenes con número, matrícula, cliente, estado y total (en el móvil, en tarjetas), ficha de la orden y historial de órdenes en la ficha del vehículo (#4).
- Ajustes del taller: precio por hora (opcional), que se propone al añadir mano de obra y se puede cambiar en cada línea. Se llega desde el panel (#4).
- Estados de la orden: desde la ficha se acepta o rechaza el presupuesto, se pasa a taller, se marca como lista y se entrega. Solo aparecen las acciones posibles desde el estado actual, sin saltos ni vuelta atrás; rechazar y entregar piden confirmación. Si el estado ya se cambió en otra pestaña, se avisa y la ficha se actualiza (#5).
- Historial de estados en la ficha de la orden, con la fecha y la hora (de España) del alta y de cada cambio. Las órdenes ya creadas empiezan con su alta como «presupuestada» (#5).
- Una orden entregada o rechazada ya no se puede modificar: ni su descripción ni sus líneas (añadir, editar o borrar). La ficha deja de ofrecerlo y la base de datos lo impide también (#5).
- Panel de pendientes: recuento de órdenes por estado (también los que están a cero), cada uno con enlace a sus órdenes; listas de presupuestos pendientes de respuesta (los más antiguos primero, con el total y desde cuándo esperan), coches en taller (con marca, modelo y avería) y coches listos para entregar, con el teléfono del cliente para llamar con un toque. Cada lista muestra hasta 10 órdenes, con «Ver todas» si hay más, y tiene su propio aviso de vacía, de carga y de error. El panel incluye además un buscador de vehículos por matrícula (#6).
- Lista de órdenes filtrada por estado (`/work-orders?estado=en-taller`), a la que se llega desde el panel (#6).
- Ajustes del taller: nombre (obligatorio) y CIF o NIF del taller, que se guarda en mayúsculas y sin separadores y se comprueba como el de los clientes; y dirección, teléfono y email, todos opcionales. El teléfono se acepta con o sin +34 y con espacios, guiones o puntos, y el email se comprueba si se rellena; cada error se muestra junto a su campo (#7).
- Presupuesto imprimible: desde la ficha de la orden, «Imprimir / Guardar PDF» abre el documento listo para imprimir o guardar en PDF desde el navegador. Sale como «Presupuesto» si la orden está presupuestada, aceptada o rechazada (con «Válido 30 días desde la fecha del presupuesto» si está presupuestada o aceptada, y con la marca «Rechazado», también en papel, si está rechazada), y como «Orden de reparación» si está en taller, lista o entregada. Incluye los datos del taller, el número, la fecha del presupuesto (y, en la orden de reparación, también la de entrada en taller), el cliente, el vehículo con los kilómetros, la avería, las líneas y la base imponible, el IVA y el total. Se imprime en A4 sin la navegación ni los botones de la app y sin partir las líneas entre páginas; en el móvil se lee sin desplazarse de lado (#7).
- Datos de demostración: `npm run demo:seed` crea el usuario de prueba (con el email ya confirmado) y su «Taller Demo», con todos los datos de contacto, 9 clientes, 12 vehículos y 15 órdenes inventados, repartidos por los seis estados en las últimas semanas, con sus líneas y su historial. Las credenciales y la conexión a Supabase solo se leen de variables de entorno; por defecto solo carga en Supabase local, y otro destino hay que confirmarlo. Si el usuario de demo ya existe no duplica nada, y con `--recrear` lo borra (solo a él) y lo vuelve a crear. Pasos de publicación en `docs/PUBLICACION.md` (#8).
- README para quien evalúa la app: qué hace, enlace a producción, usuario de prueba, capturas y cómo trabaja el equipo de agentes (#8).

### Cambiado

- El precio por hora del taller pasa a ser opcional: los talleres nuevos empiezan sin precio por hora hasta que lo fijan en «Ajustes del taller» (antes se ponían 45 € por defecto) (#4).
- La búsqueda de clientes por nombre ya no distingue tildes (agudas y graves) ni diéresis: «garcia» encuentra «García», «GARCÍA» encuentra «Garcia» y «pamies» encuentra «Pàmies». La ñ sigue contando como letra propia: «pena» no encuentra «Peña» (#13).
- Los talleres ya no se pueden borrar, ni desde la app ni desde la API: así se conservan sus órdenes y presupuestos (#6).

### Corregido

- Lo que se escribe en el cuadro de búsqueda de Clientes, Vehículos o «Nueva orden» mientras la página aún está cargando ya no se borra al terminar la carga (#4).

[Sin publicar]: https://github.com/jcmginer/gestion-taller/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/jcmginer/gestion-taller/releases/tag/v0.1.0
