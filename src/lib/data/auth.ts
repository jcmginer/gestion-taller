import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isSessionRejected } from "@/lib/auth-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };

/**
 * Usuario de la sesión actual, o `null` si no hay sesión válida.
 * Verifica la firma y la caducidad del token en el servidor (nunca se fía del cliente).
 * Un usuario borrado con token aún vigente lo detecta la base de datos (ver workshops.ts).
 */
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error) {
    if (isSessionRejected(error)) {
      return null;
    }
    throw new Error("No se ha podido comprobar la sesión.", { cause: error });
  }
  if (!data?.claims.sub) {
    return null;
  }
  return { id: data.claims.sub, email: data.claims.email ?? "" };
});

/** Usuario de la sesión actual. Sin sesión, redirige a /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export type SignInResult = { ok: true } | { ok: false; code: string | undefined };

/** Inicia sesión con email y contraseña. Guarda la sesión en cookies. */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { ok: false, code: error.code };
  }
  return { ok: true };
}

/** Cierra la sesión del usuario y borra sus cookies. */
export async function signOut(): Promise<{ ok: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  return { ok: !error };
}
