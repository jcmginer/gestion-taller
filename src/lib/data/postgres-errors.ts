import "server-only";

/** Códigos de error de Postgres que la capa de datos traduce a resultados para la interfaz. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";
export const PG_CHECK_VIOLATION = "23514";
/** `no_data_found`: lo lanza create_work_order si el vehículo no existe o es de otro taller. */
export const PG_NO_DATA_FOUND = "P0002";

/**
 * Código propio de la aplicación: los kilómetros de una orden son menos que los últimos
 * del vehículo y no se ha confirmado (trigger check_work_order_mileage). En `details`
 * llega el último kilometraje registrado.
 */
export const WORK_ORDER_MILEAGE_BELOW_PREVIOUS = "GT001";
