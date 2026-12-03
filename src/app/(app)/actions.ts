"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { getSessionUser, signOut } from "@/lib/data/auth";

export type LogoutState = ActionResult<never> | null;

/** Cierra la sesión del usuario y le lleva a /login. */
export async function logout(): Promise<LogoutState> {
  const user = await getSessionUser();
  if (user) {
    const result = await signOut();
    if (!result.ok) {
      return { ok: false, error: "No se ha podido cerrar la sesión. Inténtalo de nuevo." };
    }
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
