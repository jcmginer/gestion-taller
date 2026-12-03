import "server-only";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSessionRejected } from "@/lib/auth-session";
import { isPublicPath } from "@/lib/routes";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/** Prefijo de las cookies de sesión de Supabase (`sb-<proyecto>-auth-token`, y sus trozos). */
const AUTH_COOKIE_PREFIX = "sb-";

/**
 * Refresca la sesión de Supabase en cada petición y protege las rutas privadas:
 * sin sesión, redirige a /login; con sesión, /login lleva al panel.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // No debe haber código entre createServerClient y getClaims: es lo que refresca la sesión.
  // getClaims valida la firma del token en local (claves asimétricas), sin llamar a Auth.
  const { data } = await supabase.auth.getClaims();
  const hasValidToken = Boolean(data?.claims.sub);
  const { pathname } = request.nextUrl;

  if (!hasValidToken && !isPublicPath(pathname)) {
    return redirectKeepingCookies(request, response, "/login");
  }

  if (hasValidToken && pathname === "/login") {
    // A /login se llega con un token válido cuando la página ha detectado que el usuario
    // ya no existe (lo ha borrado el administrador). Solo aquí se pregunta a Auth:
    // si rechaza la sesión, se borran sus cookies y se muestra el login (sin bucles).
    // Si Auth no responde, se muestra el login sin redirigir: nunca puede haber bucle.
    const { error } = await supabase.auth.getUser();
    if (error && isSessionRejected(error)) {
      return clearAuthCookies(request, NextResponse.next({ request }));
    }
    if (error) {
      return response;
    }
    return redirectKeepingCookies(request, response, "/");
  }

  return response;
}

function redirectKeepingCookies(
  request: NextRequest,
  response: NextResponse,
  pathname: string,
): NextResponse {
  const target = request.nextUrl.clone();
  target.pathname = pathname;
  target.search = "";
  const redirect = NextResponse.redirect(target);
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}

/** Borra del navegador todas las cookies de sesión de Supabase que trae la petición. */
function clearAuthCookies(request: NextRequest, response: NextResponse): NextResponse {
  for (const { name } of request.cookies.getAll()) {
    if (name.startsWith(AUTH_COOKIE_PREFIX)) {
      response.cookies.set(name, "", { path: "/", maxAge: 0, expires: new Date(0) });
    }
  }
  return response;
}
