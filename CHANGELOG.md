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
