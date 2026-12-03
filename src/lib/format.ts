const eurFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  // En es-ES los miles no se agrupan por debajo de 10.000 salvo que se fuerce.
  useGrouping: "always",
});

/**
 * Formatea un importe guardado en céntimos (entero) como euros.
 * Los importes se guardan siempre en céntimos para evitar errores de coma flotante.
 */
export function formatEuros(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`El importe debe ser un número entero de céntimos: ${cents}`);
  }
  return eurFormatter.format(cents / 100);
}
