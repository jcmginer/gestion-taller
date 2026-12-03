"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { signInWithPassword } from "@/lib/data/auth";
import { type LoginField, loginErrorMessage, loginSchema } from "@/lib/login";

/** Si falla, se devuelve el email escrito para no tener que reescribirlo (nunca la contraseña). */
export type LoginState = (ActionResult<never, LoginField> & { email?: string }) | null;

/**
 * Inicia sesión con email y contraseña. No hay registro público:
 * los usuarios los da de alta el administrador.
 */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.slice(0, 254) : "";
  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Revisa los campos marcados.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      email,
    };
  }

  const result = await signInWithPassword(parsed.data.email, parsed.data.password);
  if (!result.ok) {
    return { ok: false, error: loginErrorMessage(result.code), email: parsed.data.email };
  }

  revalidatePath("/", "layout");
  redirect("/");
}
