import { z } from "zod";

/** Separadores que se toleran al escribir un teléfono, un NIF o una matrícula. */
const SEPARATORS = /[\s.-]/g;

/** Quita espacios (de cualquier tipo), guiones y puntos. */
export function stripSeparators(value: string): string {
  return value.replace(SEPARATORS, "");
}

/** Texto opcional de un formulario: recorta espacios y lo deja en `null` si queda vacío. */
export function optionalText() {
  return z
    .string({ error: "El valor no es válido." })
    .trim()
    .transform((value) => (value === "" ? null : value));
}

/**
 * Lee un campo de un formulario como texto, para volver a pintarlo si hay errores.
 * Lo que no es texto (o no viene) se toma como vacío, y se recorta a `maxLength`:
 * nunca se guarda sin validar.
 */
export function readFormText(formData: FormData, name: string, maxLength: number): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, maxLength) : "";
}
