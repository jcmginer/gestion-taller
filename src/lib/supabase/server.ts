import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente de Supabase para Server Components y Server Actions.
 * Usa la sesión del usuario guardada en cookies, así que RLS se aplica siempre.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  // Supabase consulta la hora para validar la sesión: siempre en tiempo de petición.
  await io();
  const { url, publishableKey } = getSupabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Desde un Server Component no se pueden escribir cookies.
          // No pasa nada: proxy.ts refresca la sesión en cada petición.
        }
      },
    },
  });
}
