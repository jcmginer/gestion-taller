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

const hundredthsFormatter = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 2,
  useGrouping: "always",
});

/**
 * Muestra unas horas o una cantidad guardadas en centésimas enteras con los decimales
 * necesarios: 50 → «0,5», 125 → «1,25», 400 → «4», 123456 → «1.234,56».
 */
export function formatHundredths(hundredths: number): string {
  if (!Number.isInteger(hundredths)) {
    throw new TypeError(`Se esperaba un número entero de centésimas: ${hundredths}`);
  }
  return hundredthsFormatter.format(hundredths / 100);
}

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

/** Muestra una fecha (ISO) en la hora de España: «3 de diciembre de 2026». */
export function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Fecha no válida: ${isoDate}`);
  }
  return dateFormatter.format(date);
}

const dateTimeFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

/** Muestra una fecha y hora (ISO) en la hora de España: «3 de diciembre de 2026 a las 10:05». */
export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Fecha no válida: ${isoDate}`);
  }
  return dateTimeFormatter.format(date);
}
