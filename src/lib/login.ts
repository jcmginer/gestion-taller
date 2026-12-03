import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string({ error: "Escribe tu email." })
    .trim()
    .min(1, "Escribe tu email.")
    .max(254, "El email es demasiado largo.")
    .pipe(z.email("Escribe un email válido.")),
  password: z
    .string({ error: "Escribe tu contraseña." })
    .min(1, "Escribe tu contraseña.")
    .max(72, "La contraseña es demasiado larga."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type LoginField = keyof LoginInput;

export const INVALID_CREDENTIALS_MESSAGE = "Email o contraseña incorrectos.";
export const GENERIC_LOGIN_ERROR_MESSAGE =
  "No se ha podido iniciar sesión. Inténtalo de nuevo en unos minutos.";

const LOGIN_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  invalid_credentials: INVALID_CREDENTIALS_MESSAGE,
  user_not_found: INVALID_CREDENTIALS_MESSAGE,
  email_not_confirmed: "Tu email aún no está confirmado. Habla con el administrador.",
  user_banned: "Tu usuario está desactivado. Habla con el administrador.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
  over_email_send_rate_limit: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

/** Traduce el código de error de Supabase Auth a un mensaje en español para el usuario. */
export function loginErrorMessage(code: string | undefined): string {
  if (code && Object.hasOwn(LOGIN_ERROR_MESSAGES, code)) {
    return LOGIN_ERROR_MESSAGES[code];
  }
  return GENERIC_LOGIN_ERROR_MESSAGE;
}
