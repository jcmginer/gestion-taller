"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, NAV_ITEMS } from "@/lib/routes";

/**
 * Navegación principal: barra inferior en móvil y columna lateral en escritorio.
 * La ruta actual (para marcar la sección activa) solo se conoce al recibir la petición,
 * así que va dentro de un `<Suspense>` con `AppNavFallback` como respaldo.
 */
export function AppNav() {
  const pathname = usePathname();
  return <NavMarkup pathname={pathname} />;
}

/** La misma navegación sin marcar la sección activa, mientras se conoce la ruta. */
export function AppNavFallback() {
  return <NavMarkup pathname={null} />;
}

function NavMarkup({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:static md:w-56 md:shrink-0 md:border-t-0 md:border-r md:pb-0 print:hidden"
    >
      <ul className="grid grid-cols-4 md:flex md:flex-col md:gap-1 md:p-3">
        {NAV_ITEMS.map((item) => {
          const active = pathname !== null && isActivePath(item.href, pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center px-1 text-center text-sm font-medium md:min-h-11 md:justify-start md:rounded-lg md:px-3 md:text-base ${
                  active
                    ? "text-slate-900 md:bg-slate-100"
                    : "text-slate-500 hover:text-slate-900 md:hover:bg-slate-50"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
