/** Rutas accesibles sin sesión. */
export const PUBLIC_PATHS: readonly string[] = ["/login"];

/** Indica si una ruta se puede visitar sin haber iniciado sesión. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export type NavItem = { href: string; label: string };

/** Navegación principal de la zona privada. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Panel" },
  { href: "/customers", label: "Clientes" },
  { href: "/vehicles", label: "Vehículos" },
  { href: "/work-orders", label: "Órdenes" },
];

/** Indica si un enlace de la navegación corresponde a la ruta actual. */
export function isActivePath(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
