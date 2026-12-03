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

/**
 * Muestra un teléfono español guardado normalizado (9 dígitos) como «612 345 678».
 * Si no tiene ese formato, se devuelve tal cual.
 */
export function formatPhone(phone: string): string {
  const match = /^(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : phone;
}

const kilometresFormatter = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
  useGrouping: "always",
});

/** Muestra un kilometraje entero con separador de miles: «123.456 km». */
export function formatKilometres(km: number): string {
  if (!Number.isInteger(km)) {
    throw new TypeError(`El kilometraje debe ser un número entero: ${km}`);
  }
  return `${kilometresFormatter.format(km)} km`;
}
