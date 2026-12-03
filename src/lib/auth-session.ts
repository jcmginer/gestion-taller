/** Lo que necesitamos de un error de Supabase Auth para clasificarlo. */
export type AuthErrorLike = { name?: string; status?: number; code?: string };

const REJECTED_SESSION_CODES: ReadonlySet<string> = new Set([
  "bad_jwt",
  "session_expired",
  "session_not_found",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "user_not_found",
  "user_banned",
]);

/** No hay sesión: el navegador no ha enviado cookies de Supabase. */
export function isSessionMissing(error: AuthErrorLike): boolean {
  return error.name === "AuthSessionMissingError";
}

/**
 * Indica si Supabase Auth ha rechazado la sesión de forma definitiva (no hay sesión,
 * token no válido, sesión revocada o usuario borrado). Cualquier otro error
 * (red, Auth caído) es transitorio y no debe cerrar la sesión del usuario.
 */
export function isSessionRejected(error: AuthErrorLike): boolean {
  if (isSessionMissing(error) || error.name === "AuthInvalidJwtError") {
    return true;
  }
  if (error.code && REJECTED_SESSION_CODES.has(error.code)) {
    return true;
  }
  return error.status === 401 || error.status === 403;
}
