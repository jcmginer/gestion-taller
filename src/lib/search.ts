import { z } from "zod";

/** Longitud máxima del texto de búsqueda (`?q=`) que se tiene en cuenta. */
export const SEARCH_QUERY_MAX_LENGTH = 100;

/**
 * Parámetro `?q=` de una lista con búsqueda. Si llega repetido se usa el primero.
 * Se recortan los espacios de los extremos; si falta, no es texto o es demasiado largo,
 * se toma como "" (sin búsqueda: se listan todos).
 */
export const searchQuerySchema = z
  .preprocess(
    (value) => (Array.isArray(value) ? value[0] : value),
    z.string().trim().max(SEARCH_QUERY_MAX_LENGTH),
  )
  .catch("");

/** Lee y valida el parámetro `?q=` de una lista con búsqueda. */
export function readSearchQuery(value: string | string[] | undefined): string {
  return searchQuerySchema.parse(value);
}
