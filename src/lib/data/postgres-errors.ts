import "server-only";

/** Códigos de error de Postgres que la capa de datos traduce a resultados para la interfaz. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";
export const PG_CHECK_VIOLATION = "23514";
