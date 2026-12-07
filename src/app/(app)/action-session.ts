import "server-only";
import { type CurrentUser, getSessionUser } from "@/lib/data/auth";

/** Mensaje común de las acciones de formulario cuando algún campo no es válido. */
export const INVALID_FORM_MESSAGE = "Revisa los campos marcados.";

/**
 * Comprueba en el servidor que hay sesión antes de que una Server Action toque datos:
 * nunca se fía del cliente. Devuelve el mensaje de error para el usuario, o `null` si hay sesión.
 */
export async function checkActionSession(): Promise<string | null> {
  let user: CurrentUser | null;
  try {
    user = await getSessionUser();
  } catch {
    return "No se ha podido comprobar la sesión. Inténtalo de nuevo en unos minutos.";
  }
  return user ? null : "Tu sesión ha caducado. Vuelve a iniciar sesión.";
}
