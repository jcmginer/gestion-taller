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

/**
 * Código propio: al cambiar el estado, la orden ya no está en el estado que veía el usuario
 * (otra pestaña lo cambió). En `details` llega el estado actual (change_work_order_status).
 */
export const WORK_ORDER_STATUS_CHANGED = "GT002";

/** Código propio: transición de estado no válida (D-28). */
export const WORK_ORDER_INVALID_TRANSITION = "GT003";

/**
 * Código propio: la orden está entregada o rechazada y ni ella ni sus líneas se pueden
 * modificar (D-29). En `details` llega su estado.
 */
export const WORK_ORDER_LOCKED = "GT004";
