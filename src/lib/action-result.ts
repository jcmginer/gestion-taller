/** Errores de validación por campo, con mensajes en español. */
export type FieldErrors<Field extends string> = Partial<Record<Field, string[]>>;

/** Resultado tipado de toda Server Action. */
export type ActionResult<Data, Field extends string = string> =
  { ok: true; data: Data } | { ok: false; error: string; fieldErrors?: FieldErrors<Field> };
