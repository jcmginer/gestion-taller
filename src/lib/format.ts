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

/**
 * Enlace para llamar a un teléfono español guardado normalizado (9 dígitos), con el prefijo
 * internacional: «612345678» → «tel:+34612345678». Si no tiene ese formato, se dejan solo los
 * dígitos y el «+» para que el enlace siga siendo válido.
 */
export function phoneHref(phone: string): string {
  if (/^\d{9}$/.test(phone)) {
    return `tel:+34${phone}`;
  }
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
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

/** Día del calendario (en hora de España) como «2026-12-03». */
const madridDayFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Europe/Madrid",
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Días naturales (en hora de España) que han pasado desde `isoDate` hasta `now`: 0 si es el
 * mismo día, 1 si fue ayer... Un cambio de hora no altera la cuenta. Si `isoDate` es posterior
 * a `now` (relojes desajustados), se devuelve 0.
 */
export function daysSince(isoDate: string, now: Date): number {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Fecha no válida: ${isoDate}`);
  }
  if (Number.isNaN(now.getTime())) {
    throw new RangeError("La fecha actual no es válida.");
  }
  const day = Date.parse(madridDayFormatter.format(date));
  const today = Date.parse(madridDayFormatter.format(now));
  return Math.max(0, Math.round((today - day) / MS_PER_DAY));
}

/** Cuánto tiempo hace de `isoDate`, en días naturales de España: «hoy», «ayer», «hace 3 días». */
export function formatDaysAgo(isoDate: string, now: Date): string {
  const days = daysSince(isoDate, now);
  if (days === 0) {
    return "hoy";
  }
  return days === 1 ? "ayer" : `hace ${days} días`;
}
