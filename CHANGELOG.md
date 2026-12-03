# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y versionado [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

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

### Cambiado

- La búsqueda de clientes por nombre ya no distingue tildes (agudas y graves) ni diéresis: «garcia» encuentra «García», «GARCÍA» encuentra «Garcia» y «pamies» encuentra «Pàmies». La ñ sigue contando como letra propia: «pena» no encuentra «Peña» (#13).
