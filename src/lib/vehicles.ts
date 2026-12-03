import { z } from "zod";
import { optionalText, readFormText, stripSeparators } from "./forms";
import { SEARCH_QUERY_MAX_LENGTH } from "./search";

/** Límites: los mismos que imponen los `check` de la tabla `vehicles`. */
export const PLATE_MIN_LENGTH = 2;
export const PLATE_MAX_LENGTH = 12;
export const VEHICLE_MAKE_MAX_LENGTH = 60;
export const VEHICLE_MODEL_MAX_LENGTH = 80;
export const VEHICLE_MIN_YEAR = 1900;
export const VIN_LENGTH = 17;
export const MAX_MILEAGE_KM = 9_999_999;

/** Longitud máxima de lo que se lee de cada campo del formulario (solo para repintarlo). */
const FORM_VALUE_MAX_LENGTH = VEHICLE_MODEL_MAX_LENGTH + 1;

const PLATE_PATTERN = new RegExp(`^[A-Z0-9]{${PLATE_MIN_LENGTH},${PLATE_MAX_LENGTH}}$`);
/** VIN: 17 letras o dígitos, sin I, O ni Q (se confunden con 1 y 0). */
const VIN_PATTERN = new RegExp(`^[A-HJ-NPR-Z0-9]{${VIN_LENGTH}}$`);

/** Pone una matrícula en mayúsculas y sin espacios, guiones ni puntos. */
export function normalizePlate(raw: string): string {
  return stripSeparators(raw).toUpperCase();
}

/**
 * Indica si una matrícula (ya normalizada) es válida: de 2 a 12 letras (A-Z) o dígitos.
 * No se exige el formato español actual para admitir matrículas antiguas, históricas o extranjeras.
 * La base de datos aplica la misma regla (`vehicles_plate_format`).
 */
export function isValidPlate(value: string): boolean {
  return PLATE_PATTERN.test(value);
}

/** Pone un número de bastidor (VIN) en mayúsculas y sin espacios, guiones ni puntos. */
export function normalizeVin(raw: string): string {
  return stripSeparators(raw).toUpperCase();
}

/** Indica si un VIN (ya normalizado) tiene 17 letras o dígitos, sin I, O ni Q. */
export function isValidVin(value: string): boolean {
  return VIN_PATTERN.test(value);
}

/**
 * Año máximo admitido: el actual más uno (modelos del año siguiente).
 * Se toma el año en UTC, igual que la base de datos (`vehicles_year_range`).
 */
export function maxVehicleYear(now: Date = new Date()): number {
  return now.getUTCFullYear() + 1;
}

/** Kilómetros: dígitos seguidos o agrupados de tres en tres con punto o espacio. */
const MILEAGE_PATTERN = /^(?:\d+|\d{1,3}(?:[.\s]\d{3})+)$/;

/**
 * Convierte los kilómetros escritos por el usuario en un entero.
 * Admite separadores de miles con puntos o espacios («123.456», «123 456»), pero no
 * decimales: «1.5» o «1,5» no son válidos.
 * Devuelve `null` si no es un número entero entre 0 y 9.999.999.
 */
export function parseMileage(raw: string): number | null {
  const trimmed = raw.trim();
  if (!MILEAGE_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(/[.\s]/g, ""));
  return value <= MAX_MILEAGE_KM ? value : null;
}

/** Identificador de un vehículo (llega en la URL o en la acción de edición). */
export const vehicleIdSchema = z.uuid("El vehículo no es válido.");

export const vehicleSchema = z.object({
  plate: z
    .string({ error: "Escribe la matrícula." })
    .trim()
    .min(1, "Escribe la matrícula.")
    .transform((value, context) => {
      const plate = normalizePlate(value);
      if (!isValidPlate(plate)) {
        context.addIssue({
          code: "custom",
          message: `Escribe una matrícula de ${PLATE_MIN_LENGTH} a ${PLATE_MAX_LENGTH} letras o números (los espacios y guiones se quitan solos).`,
        });
        return z.NEVER;
      }
      return plate;
    }),
  make: z
    .string({ error: "Escribe la marca." })
    .trim()
    .min(1, "Escribe la marca.")
    .max(
      VEHICLE_MAKE_MAX_LENGTH,
      `La marca no puede tener más de ${VEHICLE_MAKE_MAX_LENGTH} caracteres.`,
    ),
  model: z
    .string({ error: "Escribe el modelo." })
    .trim()
    .min(1, "Escribe el modelo.")
    .max(
      VEHICLE_MODEL_MAX_LENGTH,
      `El modelo no puede tener más de ${VEHICLE_MODEL_MAX_LENGTH} caracteres.`,
    ),
  year: optionalText().transform((value, context) => {
    if (value === null) {
      return null;
    }
    // El año máximo se calcula al validar, no al cargar el módulo (el servidor puede pasar de año).
    const maxYear = maxVehicleYear();
    const year = /^\d{4}$/.test(value) ? Number(value) : NaN;
    if (!(year >= VEHICLE_MIN_YEAR && year <= maxYear)) {
      context.addIssue({
        code: "custom",
        message: `Escribe un año entre ${VEHICLE_MIN_YEAR} y ${maxYear}.`,
      });
      return z.NEVER;
    }
    return year;
  }),
  vin: optionalText()
    .transform((value) => (value === null ? null : normalizeVin(value)))
    .refine((value) => value === null || isValidVin(value), {
      message: `El bastidor (VIN) tiene ${VIN_LENGTH} letras o números, sin I, O ni Q.`,
    }),
  mileage: optionalText().transform((value, context) => {
    if (value === null) {
      return null;
    }
    const mileage = parseMileage(value);
    if (mileage === null) {
      context.addIssue({
        code: "custom",
        message: "Escribe los kilómetros como un número entero, sin decimales.",
      });
      return z.NEVER;
    }
    return mileage;
  }),
});

export type VehicleInput = z.infer<typeof vehicleSchema>;
export type VehicleField = keyof VehicleInput;

/** Valores tal como los escribió el usuario, para volver a mostrarlos si hay errores. */
export type VehicleFormValues = Record<VehicleField, string>;

/** Formulario vacío (alta de un vehículo). */
export const EMPTY_VEHICLE_FORM_VALUES: VehicleFormValues = {
  plate: "",
  make: "",
  model: "",
  year: "",
  vin: "",
  mileage: "",
};

/** Lee los campos del formulario de vehículo como texto (solo para repintarlo). */
export function readVehicleFormValues(formData: FormData): VehicleFormValues {
  const read = (field: VehicleField): string =>
    readFormText(formData, field, FORM_VALUE_MAX_LENGTH);
  // Objeto literal con el tipo `VehicleFormValues`: si se añade un campo al esquema
  // y no se lee aquí, TypeScript da error.
  return {
    plate: read("plate"),
    make: read("make"),
    model: read("model"),
    year: read("year"),
    vin: read("vin"),
    mileage: read("mileage"),
  };
}

/**
 * Prepara la búsqueda por matrícula a partir de lo que escribe el usuario:
 * ignora mayúsculas, espacios, guiones y puntos.
 * Devuelve `null` si no hay nada que buscar (se listan todos).
 * Si queda algo que no son letras ni dígitos, se devuelve igual: no coincidirá con ninguna matrícula.
 */
export function parsePlateSearch(query: string): string | null {
  const term = normalizePlate(query.slice(0, SEARCH_QUERY_MAX_LENGTH));
  return term === "" ? null : term;
}
