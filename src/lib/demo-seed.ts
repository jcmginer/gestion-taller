/**
 * Datos de demostración y reglas puras de `npm run demo:seed` (issue #8).
 *
 * Aquí no hay acceso a la base de datos: el script `scripts/demo-seed.ts` lee la configuración
 * con `readDemoSeedConfig`, obtiene el calendario con `planDemoWorkOrders` y lo carga en
 * Supabase pasando por las reglas de la base de datos (RLS, transiciones, numeración...).
 *
 * El script se ejecuta con Node sin compilar, así que este fichero solo importa con extensión
 * `.ts` (o solo tipos, que Node elimina).
 *
 * Todos los datos son inventados (criterio en docs/PUBLICACION.md):
 * - nombres: combinaciones inventadas de nombres y apellidos comunes, y empresas con «Demo» o
 *   «Ejemplo» en el nombre;
 * - teléfonos: 790 00 01 NN, fuera de los rangos de móvil (6 y 71 a 74) y de fijo (8 y 9);
 * - matrículas: formato actual (4 cifras y 3 consonantes) con series que empiezan por X o Y,
 *   que la DGT todavía no ha llegado a asignar;
 * - emails: dominio reservado `example.com`;
 * - CIF/NIF: valores de ejemplo con patrón evidente y control válido.
 */
import { isLocalUrl } from "./local-url.ts";
import type { Database } from "./supabase/types";

type WorkOrderStatus = Database["public"]["Enums"]["work_order_status"];
type WorkOrderLineKind = Database["public"]["Enums"]["work_order_line_kind"];

// --- Configuración del script -----------------------------------------------------------------

/** Variables de entorno que lee el script. Nunca llevan valor en el repositorio (D-08). */
export const DEMO_SEED_ENV = {
  url: "SUPABASE_URL",
  secretKey: "SUPABASE_SECRET_KEY",
  email: "DEMO_USER_EMAIL",
  password: "DEMO_USER_PASSWORD",
} as const;

/** Opción para borrar el usuario de demo (y, en cascada, su taller) y volver a crearlo. */
export const RECREATE_FLAG = "--recrear";
/** Opción para tomar la URL y la clave secreta de Supabase local (`npx supabase status`). */
export const LOCAL_FLAG = "--local";
/** Opción para confirmar un destino que no es local: `--confirmar-destino=<URL>`. */
export const CONFIRM_TARGET_FLAG = "--confirmar-destino";

/** Mínimo de caracteres de la contraseña del usuario de demo. */
export const DEMO_PASSWORD_MIN_LENGTH = 8;

export type DemoSeedConfig = {
  supabaseUrl: string;
  secretKey: string;
  email: string;
  password: string;
  /** Borrar y recrear el usuario de demo si ya existe. */
  recreate: boolean;
  /** Si el destino es Supabase local. Si no, se confirmó con `--confirmar-destino`. */
  local: boolean;
};

export type DemoSeedConfigResult =
  { ok: true; config: DemoSeedConfig } | { ok: false; error: string };

/** URL y clave secreta de Supabase local, tal como las da `npx supabase status`. */
export type LocalSupabaseCredentials = { url: string; secretKey: string };

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Lee y comprueba la configuración del script a partir del entorno y de sus opciones.
 *
 * - Email y contraseña del usuario de demo, y URL y clave secreta de Supabase, salen siempre
 *   del entorno; con `--local`, la URL y la clave se toman de Supabase local (`readLocal`).
 * - Si el destino no es local, hay que confirmarlo con `--confirmar-destino=<la misma URL>`.
 * - Si falta algo o una opción no se conoce, devuelve el error en español sin tocar nada.
 */
export function readDemoSeedConfig(
  env: Env,
  args: readonly string[],
  readLocal: () => LocalSupabaseCredentials,
): DemoSeedConfigResult {
  let recreate = false;
  let useLocal = false;
  let confirmedTarget: string | null = null;
  for (const arg of args) {
    if (arg === RECREATE_FLAG) {
      recreate = true;
    } else if (arg === LOCAL_FLAG) {
      useLocal = true;
    } else if (arg.startsWith(`${CONFIRM_TARGET_FLAG}=`)) {
      confirmedTarget = arg.slice(CONFIRM_TARGET_FLAG.length + 1).trim();
    } else {
      return {
        ok: false,
        error: `Opción desconocida: «${arg}». Opciones válidas: ${LOCAL_FLAG}, ${RECREATE_FLAG} y ${CONFIRM_TARGET_FLAG}=<URL>.`,
      };
    }
  }

  const value = (name: string): string => env[name]?.trim() ?? "";
  const required: string[] = useLocal
    ? [DEMO_SEED_ENV.email, DEMO_SEED_ENV.password]
    : [DEMO_SEED_ENV.url, DEMO_SEED_ENV.secretKey, DEMO_SEED_ENV.email, DEMO_SEED_ENV.password];
  const missing = required.filter((name) => value(name) === "");
  if (missing.length > 0) {
    return {
      ok: false,
      error: [
        `Faltan variables de entorno: ${missing.join(", ")}.`,
        "Expórtalas en la terminal antes de lanzar el script (ver docs/PUBLICACION.md); no se guardan en el repositorio.",
      ].join("\n"),
    };
  }

  const password = env[DEMO_SEED_ENV.password] ?? "";
  if (password.length < DEMO_PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      error: `La contraseña del usuario de demo (${DEMO_SEED_ENV.password}) tiene que tener al menos ${DEMO_PASSWORD_MIN_LENGTH} caracteres.`,
    };
  }

  let supabaseUrl: string;
  let secretKey: string;
  if (useLocal) {
    try {
      ({ url: supabaseUrl, secretKey } = readLocal());
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  } else {
    supabaseUrl = value(DEMO_SEED_ENV.url);
    secretKey = value(DEMO_SEED_ENV.secretKey);
  }

  const origin = urlOrigin(supabaseUrl);
  if (origin === null) {
    return {
      ok: false,
      error: `La URL de Supabase no es válida: «${supabaseUrl}». Tiene que empezar por http:// o https://.`,
    };
  }

  const local = isLocalUrl(supabaseUrl);
  if (!local) {
    if (confirmedTarget === null) {
      return {
        ok: false,
        error: [
          `Carga detenida: el destino no es Supabase local, es ${origin}.`,
          "Si de verdad quieres cargar la demo ahí, repite el comando añadiendo:",
          `  ${CONFIRM_TARGET_FLAG}=${origin}`,
        ].join("\n"),
      };
    }
    if (urlOrigin(confirmedTarget) !== origin) {
      return {
        ok: false,
        error: [
          `Carga detenida: la confirmación («${confirmedTarget}») no coincide con el destino (${origin}).`,
          `Para confirmar este destino usa ${CONFIRM_TARGET_FLAG}=${origin}`,
        ].join("\n"),
      };
    }
  }

  return {
    ok: true,
    config: {
      supabaseUrl,
      secretKey,
      email: value(DEMO_SEED_ENV.email),
      password,
      recreate,
      local,
    },
  };
}

/** Origen (`https://host:puerto`) de una URL http(s), o `null` si no es válida. */
function urlOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

// --- Usuario de demo ya existente ------------------------------------------------------------

/**
 * Marca del usuario de demo en su `app_metadata`. La pone el script al crearlo con la clave
 * secreta; el propio usuario no puede cambiar su `app_metadata`, así que un usuario normal
 * nunca la lleva.
 */
export const DEMO_USER_MARK = { demo: true } as const;

/** Indica si el `app_metadata` de un usuario lleva la marca de usuario de demo. */
export function isDemoUser(appMetadata: unknown): boolean {
  return (
    typeof appMetadata === "object" &&
    appMetadata !== null &&
    "demo" in appMetadata &&
    appMetadata.demo === true
  );
}

/** Qué hacer según el usuario que ya tenga el email de demo. */
export type ExistingUserDecision =
  { action: "create" } | { action: "recreate"; userId: string } | { action: "stop"; error: string };

/**
 * Decide qué hacer con el email del usuario de demo:
 * - si no existe nadie con ese email, se crea;
 * - si existe y no lleva la marca de demo, es un usuario real: no se toca (ni se borra ni se
 *   le cargan datos), con o sin `--recrear`;
 * - si es el usuario de demo, sin `--recrear` se detiene para no duplicar y con `--recrear`
 *   se borra (solo él) y se vuelve a crear.
 */
export function decideExistingUser(
  existing: { id: string; appMetadata: unknown } | null,
  recreate: boolean,
): ExistingUserDecision {
  if (existing === null) {
    return { action: "create" };
  }
  if (!isDemoUser(existing.appMetadata)) {
    return {
      action: "stop",
      error: [
        "Ya existe un usuario con ese email y no es el usuario de demo: no se toca (ni se borra ni se le cargan datos).",
        `Usa en ${DEMO_SEED_ENV.email} un email que no sea de ningún usuario.`,
      ].join("\n"),
    };
  }
  if (!recreate) {
    return {
      action: "stop",
      error: [
        "El usuario de demo ya existe: no se carga nada para no duplicar datos.",
        `Para borrarlo (solo a él, con su taller y sus datos) y volver a crearlo, repite con ${RECREATE_FLAG}.`,
      ].join("\n"),
    };
  }
  return { action: "recreate", userId: existing.id };
}

// --- Datos de la demo ---------------------------------------------------------------------------

/** Nombre del taller de demostración. */
export const DEMO_WORKSHOP_NAME = "Taller Demo";

/** Taller de demostración: todos sus datos de contacto rellenos e inventados. */
export const DEMO_WORKSHOP = {
  name: DEMO_WORKSHOP_NAME,
  tax_id: "B12345674",
  address: "Polígono Industrial Ejemplo, nave 7, 46000 Valencia",
  phone: "790000100",
  email: "taller-demo@example.com",
  default_hourly_rate_cents: 4500,
} as const;

export type DemoCustomer = {
  key: string;
  name: string;
  phone: string;
  email?: string;
  taxId?: string;
  notes?: string;
};

export const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  {
    key: "lucia",
    name: "Lucía Navarro Gil",
    phone: "790000101",
    email: "lucia.navarro@example.com",
  },
  { key: "javier", name: "Javier Soler Prats", phone: "790000102" },
  {
    key: "carmen",
    name: "Carmen Ruiz Ortega",
    phone: "790000103",
    email: "carmen.ruiz@example.com",
    taxId: "12345678Z",
  },
  {
    key: "transportes",
    name: "Transportes Ejemplo del Turia S.L.",
    phone: "790000104",
    email: "flota@example.com",
    taxId: "B11111119",
    notes: "Flota de reparto. Facturar a final de mes.",
  },
  { key: "pablo", name: "Pablo Medina Rius", phone: "790000105" },
  {
    key: "rosa",
    name: "Rosa Llorente Vidal",
    phone: "790000106",
    email: "rosa.llorente@example.com",
  },
  {
    key: "autoescuela",
    name: "Autoescuela Demo Centro S.L.",
    phone: "790000107",
    email: "autoescuela@example.com",
    taxId: "B00000000",
    notes: "Coches de prácticas: avisar con un día de antelación.",
  },
  { key: "andres", name: "Andrés Peris Mora", phone: "790000108", taxId: "00000000T" },
  {
    key: "elena",
    name: "Elena Campos Ferrer",
    phone: "790000109",
    email: "elena.campos@example.com",
  },
];

export type DemoVehicle = {
  key: string;
  customerKey: string;
  plate: string;
  make: string;
  model: string;
  year: number;
};

export const DEMO_VEHICLES: readonly DemoVehicle[] = [
  {
    key: "ibiza",
    customerKey: "lucia",
    plate: "4821XBC",
    make: "Seat",
    model: "Ibiza",
    year: 2017,
  },
  {
    key: "clio",
    customerKey: "lucia",
    plate: "1593XDF",
    make: "Renault",
    model: "Clio",
    year: 2021,
  },
  {
    key: "golf",
    customerKey: "javier",
    plate: "7302XGH",
    make: "Volkswagen",
    model: "Golf",
    year: 2015,
  },
  {
    key: "corolla",
    customerKey: "carmen",
    plate: "2648XJK",
    make: "Toyota",
    model: "Corolla",
    year: 2020,
  },
  {
    key: "transit",
    customerKey: "transportes",
    plate: "5917XLM",
    make: "Ford",
    model: "Transit",
    year: 2019,
  },
  {
    key: "berlingo",
    customerKey: "transportes",
    plate: "8034XNP",
    make: "Citroën",
    model: "Berlingo",
    year: 2022,
  },
  {
    key: "p308",
    customerKey: "pablo",
    plate: "3375XRS",
    make: "Peugeot",
    model: "308",
    year: 2016,
  },
  {
    key: "sportage",
    customerKey: "rosa",
    plate: "6152XTV",
    make: "Kia",
    model: "Sportage",
    year: 2023,
  },
  {
    key: "i20a",
    customerKey: "autoescuela",
    plate: "9246XWZ",
    make: "Hyundai",
    model: "i20",
    year: 2022,
  },
  {
    key: "i20b",
    customerKey: "autoescuela",
    plate: "9247YBC",
    make: "Hyundai",
    model: "i20",
    year: 2023,
  },
  {
    key: "corsa",
    customerKey: "andres",
    plate: "0489YDF",
    make: "Opel",
    model: "Corsa",
    year: 2012,
  },
  {
    key: "sandero",
    customerKey: "elena",
    plate: "7731YGH",
    make: "Dacia",
    model: "Sandero",
    year: 2019,
  },
];

export type DemoLine = {
  kind: WorkOrderLineKind;
  description: string;
  /** Solo en recambios. */
  reference?: string;
  /** Horas o cantidad en centésimas (1,5 h = 150). */
  quantityHundredths: number;
  /** Precio por hora o por unidad, en céntimos y sin IVA. */
  unitPriceCents: number;
};

/** Un momento del historial: hace cuántos días (en España) y a qué hora («HH:MM»). */
export type DemoMoment = { daysAgo: number; time: string };

/** Paso del historial de una orden: el alta (siempre «presupuestada») y cada cambio de estado. */
export type DemoHistoryStep = DemoMoment & { status: WorkOrderStatus };

export type DemoWorkOrder = {
  vehicleKey: string;
  description: string;
  mileageKm: number;
  lines: readonly DemoLine[];
  /** El primer paso es el alta (presupuestada); el último, el estado actual. */
  history: readonly DemoHistoryStep[];
};

const labour = (description: string, hours: number, rateCents = 4500): DemoLine => ({
  kind: "labour",
  description,
  quantityHundredths: hours,
  unitPriceCents: rateCents,
});

const part = (
  description: string,
  reference: string,
  quantityHundredths: number,
  unitPriceCents: number,
): DemoLine => ({ kind: "part", description, reference, quantityHundredths, unitPriceCents });

/**
 * Órdenes de la demo: 15, repartidas por los seis estados (3 presupuestadas, 2 aceptadas,
 * 2 rechazadas, 3 en taller, 2 listas y 3 entregadas) en las últimas cinco semanas.
 * En cada vehículo, las órdenes posteriores llevan más kilómetros.
 */
export const DEMO_WORK_ORDERS: readonly DemoWorkOrder[] = [
  {
    vehicleKey: "golf",
    description: "Revisión de los 90.000 km",
    mileageKm: 89_650,
    lines: [
      labour("Revisión según el plan de mantenimiento", 150),
      part("Aceite 5W30 (litros)", "ACE-5W30", 450, 950),
      part("Filtro de aceite", "FO-1180", 100, 1290),
      part("Filtro de aire", "FA-2231", 100, 1850),
    ],
    history: [
      { status: "quoted", daysAgo: 34, time: "09:10" },
      { status: "approved", daysAgo: 34, time: "11:30" },
      { status: "in_progress", daysAgo: 33, time: "08:30" },
      { status: "ready", daysAgo: 32, time: "17:45" },
      { status: "delivered", daysAgo: 31, time: "10:15" },
    ],
  },
  {
    vehicleKey: "transit",
    description: "Cambio de pastillas y discos delanteros",
    mileageKm: 142_300,
    lines: [
      labour("Sustitución de pastillas y discos delanteros", 175),
      part("Juego de pastillas delanteras", "PF-4410", 100, 6490),
      part("Disco de freno delantero", "DF-2875", 200, 5820),
    ],
    history: [
      { status: "quoted", daysAgo: 29, time: "08:45" },
      { status: "approved", daysAgo: 29, time: "10:05" },
      { status: "in_progress", daysAgo: 28, time: "08:20" },
      { status: "ready", daysAgo: 27, time: "13:30" },
      { status: "delivered", daysAgo: 26, time: "18:10" },
    ],
  },
  {
    vehicleKey: "p308",
    description: "Ruido en la caja de cambios al meter segunda",
    mileageKm: 158_900,
    lines: [
      labour("Diagnosis de la caja de cambios", 100),
      part("Kit de embrague con volante bimasa", "KE-3080", 100, 38900),
      labour("Sustitución del embrague", 600),
    ],
    history: [
      { status: "quoted", daysAgo: 25, time: "12:15" },
      { status: "rejected", daysAgo: 23, time: "09:40" },
    ],
  },
  {
    vehicleKey: "corsa",
    description: "No arranca en frío: revisar batería y motor de arranque",
    mileageKm: 187_400,
    lines: [
      labour("Comprobación del circuito de arranque", 50),
      part("Batería 60 Ah", "BAT-60", 100, 8950),
      labour("Sustitución de la batería", 25),
    ],
    history: [
      { status: "quoted", daysAgo: 22, time: "09:00" },
      { status: "approved", daysAgo: 22, time: "09:35" },
      { status: "in_progress", daysAgo: 22, time: "10:00" },
      { status: "ready", daysAgo: 21, time: "12:20" },
      { status: "delivered", daysAgo: 20, time: "17:30" },
    ],
  },
  {
    vehicleKey: "clio",
    description: "Golpe en la puerta delantera derecha",
    mileageKm: 41_250,
    lines: [
      labour("Desmontaje, reparación y montaje de la puerta", 400),
      labour("Pintura de la puerta", 300),
      part("Material de pintura", "PIN-MAT", 100, 11500),
    ],
    history: [{ status: "quoted", daysAgo: 15, time: "16:50" }],
  },
  {
    vehicleKey: "sandero",
    description: "Presupuesto de pintura del paragolpes trasero",
    mileageKm: 64_200,
    lines: [
      labour("Reparación y pintura del paragolpes", 350),
      part("Material de pintura", "PIN-MAT", 100, 8500),
    ],
    history: [
      { status: "quoted", daysAgo: 12, time: "11:20" },
      { status: "rejected", daysAgo: 9, time: "13:05" },
    ],
  },
  {
    vehicleKey: "ibiza",
    description: "Fallo de climatización: no enfría",
    mileageKm: 98_700,
    lines: [
      labour("Diagnosis del circuito de climatización", 100),
      part("Gas refrigerante R134a (kg)", "GAS-134", 55, 4800),
      part("Válvula de expansión", "VE-0217", 100, 7480),
      labour("Sustitución de la válvula y carga de gas", 200),
    ],
    history: [
      { status: "quoted", daysAgo: 9, time: "10:30" },
      { status: "approved", daysAgo: 8, time: "09:15" },
      { status: "in_progress", daysAgo: 4, time: "08:30" },
    ],
  },
  {
    vehicleKey: "sportage",
    description: "Revisión anual y cambio de escobillas",
    mileageKm: 15_400,
    lines: [
      labour("Revisión anual", 100),
      part("Aceite 0W20 (litros)", "ACE-0W20", 500, 1150),
      part("Filtro de aceite", "FO-2210", 100, 1490),
      part("Juego de escobillas", "ESC-650", 100, 2790),
    ],
    history: [
      { status: "quoted", daysAgo: 8, time: "08:40" },
      { status: "approved", daysAgo: 8, time: "09:00" },
      { status: "in_progress", daysAgo: 7, time: "08:15" },
      { status: "ready", daysAgo: 1, time: "18:00" },
    ],
  },
  {
    vehicleKey: "corolla",
    description: "Cambio de neumáticos delanteros y alineado",
    mileageKm: 54_800,
    lines: [
      part("Neumático 205/55 R16", "NEU-205-16", 200, 8900),
      labour("Montaje, equilibrado y alineado", 100),
    ],
    history: [
      { status: "quoted", daysAgo: 6, time: "17:20" },
      { status: "approved", daysAgo: 5, time: "10:10" },
    ],
  },
  {
    vehicleKey: "i20b",
    description: "Cambio de embrague",
    mileageKm: 121_500,
    lines: [
      part("Kit de embrague", "KE-0120", 100, 24500),
      labour("Sustitución del embrague", 450),
    ],
    history: [
      { status: "quoted", daysAgo: 5, time: "09:05" },
      { status: "approved", daysAgo: 5, time: "12:30" },
      { status: "in_progress", daysAgo: 3, time: "08:10" },
    ],
  },
  {
    vehicleKey: "golf",
    description: "Ruido en la suspensión trasera",
    mileageKm: 91_980,
    lines: [
      labour("Diagnosis de la suspensión trasera", 50),
      part("Amortiguador trasero", "AM-7302", 200, 7650),
      labour("Sustitución de los amortiguadores traseros", 200),
    ],
    history: [{ status: "quoted", daysAgo: 4, time: "11:45" }],
  },
  {
    vehicleKey: "i20a",
    description: "Sustitución de la correa de distribución",
    mileageKm: 89_900,
    lines: [
      part("Kit de distribución con bomba de agua", "KD-0920", 100, 32900),
      labour("Sustitución de la distribución", 350),
      part("Anticongelante (litros)", "ANT-G12", 400, 690),
    ],
    history: [
      { status: "quoted", daysAgo: 4, time: "16:00" },
      { status: "approved", daysAgo: 4, time: "16:30" },
      { status: "in_progress", daysAgo: 3, time: "09:00" },
      { status: "ready", daysAgo: 0, time: "09:30" },
    ],
  },
  {
    vehicleKey: "berlingo",
    description: "Revisión de los 30.000 km",
    mileageKm: 30_150,
    lines: [
      labour("Revisión según el plan de mantenimiento", 100),
      part("Aceite 5W30 (litros)", "ACE-5W30", 450, 950),
      part("Filtro de aceite", "FO-1180", 100, 1290),
      part("Filtro de habitáculo", "FH-0890", 100, 1590),
    ],
    history: [
      { status: "quoted", daysAgo: 3, time: "12:00" },
      { status: "approved", daysAgo: 2, time: "08:50" },
    ],
  },
  {
    vehicleKey: "transit",
    description: "Luz de avería del motor encendida",
    mileageKm: 145_020,
    lines: [labour("Diagnosis electrónica", 100)],
    history: [
      { status: "quoted", daysAgo: 2, time: "15:30" },
      { status: "approved", daysAgo: 2, time: "15:45" },
      { status: "in_progress", daysAgo: 1, time: "08:30" },
    ],
  },
  {
    vehicleKey: "corsa",
    description: "Cambio de amortiguadores delanteros",
    mileageKm: 188_950,
    lines: [
      part("Amortiguador delantero", "AM-0489", 200, 6890),
      labour("Sustitución de los amortiguadores delanteros", 200),
    ],
    history: [{ status: "quoted", daysAgo: 1, time: "10:20" }],
  },
];

/** Orden con su historial de estados (con o sin fechas ya calculadas). */
type WithHistory = { history: readonly { status: WorkOrderStatus }[] };

/** Estado actual de una orden de la demo: el último paso de su historial. */
export function currentDemoStatus(order: WithHistory): WorkOrderStatus {
  const last = order.history.at(-1);
  if (!last) {
    throw new Error("Una orden de la demo tiene que tener al menos el alta en su historial.");
  }
  return last.status;
}

/** Cuántas órdenes de la lista quedan en cada estado (también los que tienen 0). */
export function countDemoWorkOrdersByStatus(
  orders: readonly WithHistory[],
): Record<WorkOrderStatus, number> {
  const counts: Record<WorkOrderStatus, number> = {
    quoted: 0,
    approved: 0,
    rejected: 0,
    in_progress: 0,
    ready: 0,
    delivered: 0,
  };
  for (const order of orders) {
    counts[currentDemoStatus(order)] += 1;
  }
  return counts;
}

// --- Calendario ---------------------------------------------------------------------------------

const TIME_ZONE = "Europe/Madrid";
const MINUTE_MS = 60_000;

/** Fecha (año, mes, día) de un instante en la hora de España. */
function madridDate(instant: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: "year" | "month" | "day") =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** Diferencia (en ms) entre la hora de España y UTC en un instante dado. */
function madridOffsetMs(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  const asUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Instante de una fecha y hora de reloj en España (`month` de 1 a 12; `day` puede desbordar). */
export function madridWallTime(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
): Date {
  const wall = Date.UTC(year, month - 1, day, hours, minutes);
  // Dos pasadas: la segunda corrige el desfase si el cambio de hora cae entre medias.
  let instant = wall - madridOffsetMs(new Date(wall));
  instant = wall - madridOffsetMs(new Date(instant));
  return new Date(instant);
}

/** Lee una hora «HH:MM» (de 00:00 a 23:59). */
export function parseClockTime(value: string): { hours: number; minutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) {
    throw new Error(`Hora no válida en los datos de la demo: «${value}».`);
  }
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

/** Instante de un momento de la demo («hace N días, a las HH:MM» en España), contado desde `now`. */
export function demoMomentToDate(moment: DemoMoment, now: Date): Date {
  if (!Number.isInteger(moment.daysAgo) || moment.daysAgo < 0) {
    throw new Error(`Días no válidos en los datos de la demo: ${moment.daysAgo}.`);
  }
  const { year, month, day } = madridDate(now);
  const { hours, minutes } = parseClockTime(moment.time);
  return madridWallTime(year, month, day - moment.daysAgo, hours, minutes);
}

/**
 * Ajusta los instantes de toda la demo (en orden cronológico) para que:
 * - ninguno quede en el futuro (si se carga a primera hora, lo de «hoy» se acerca a `now`);
 * - ninguno quede antes del 1 de enero del año actual en España: las órdenes se numeran con el
 *   año en que se crean (D-33), y una orden de diciembre con número del año nuevo no cuadra;
 * - sigan en el mismo orden, separados al menos un minuto.
 * Devuelve los instantes ajustados en el mismo orden.
 */
export function fitDemoTimeline(instants: readonly Date[], now: Date): Date[] {
  const yearStart = madridWallTime(madridDate(now).year, 1, 1, 0, 0).getTime();
  const times = instants.map((instant) => instant.getTime());
  for (let i = 1; i < times.length; i++) {
    if ((times[i] ?? 0) < (times[i - 1] ?? 0)) {
      throw new Error("Los instantes de la demo tienen que ir en orden cronológico.");
    }
  }
  // Hacia atrás: nada en el futuro, y cada uno al menos un minuto antes del siguiente.
  let limit = now.getTime();
  for (let i = times.length - 1; i >= 0; i--) {
    const fitted = Math.min(times[i] ?? limit, limit);
    times[i] = fitted;
    limit = fitted - MINUTE_MS;
  }
  // Hacia delante: nada antes del año actual, y cada uno al menos un minuto después del anterior.
  let floor = yearStart;
  for (let i = 0; i < times.length; i++) {
    const fitted = Math.max(times[i] ?? floor, floor);
    times[i] = fitted;
    floor = fitted + MINUTE_MS;
  }
  return times.map((time) => new Date(time));
}

/** Paso del historial ya con su instante. */
export type PlannedHistoryStep = { status: WorkOrderStatus; at: Date };

/** Orden de la demo con su historial ya fechado. */
export type PlannedWorkOrder = Omit<DemoWorkOrder, "history"> & {
  history: PlannedHistoryStep[];
};

/**
 * Calendario de las órdenes de la demo contado desde `now`: ordenadas por fecha de alta (así
 * su número correlativo sigue el calendario, D-33) y con cada paso del historial fechado y
 * ajustado con `fitDemoTimeline`.
 */
export function planDemoWorkOrders(
  now: Date,
  orders: readonly DemoWorkOrder[] = DEMO_WORK_ORDERS,
): PlannedWorkOrder[] {
  const steps = orders.flatMap((order, orderIndex) =>
    order.history.map((step, stepIndex) => ({
      orderIndex,
      stepIndex,
      status: step.status,
      at: demoMomentToDate(step, now),
    })),
  );
  // Orden cronológico estable: a igual instante, el orden de los datos.
  steps.sort(
    (a, b) =>
      a.at.getTime() - b.at.getTime() || a.orderIndex - b.orderIndex || a.stepIndex - b.stepIndex,
  );
  const fitted = fitDemoTimeline(
    steps.map((step) => step.at),
    now,
  );

  const planned: PlannedWorkOrder[] = orders.map((order) => ({
    vehicleKey: order.vehicleKey,
    description: order.description,
    mileageKm: order.mileageKm,
    lines: order.lines,
    history: order.history.map((step) => ({ status: step.status, at: now })),
  }));
  steps.forEach((step, index) => {
    const order = planned[step.orderIndex];
    const at = fitted[index];
    if (order && at) {
      order.history[step.stepIndex] = { status: step.status, at };
    }
  });
  return planned
    .map((order, index) => ({ order, index }))
    .sort(
      (a, b) =>
        (a.order.history[0]?.at.getTime() ?? 0) - (b.order.history[0]?.at.getTime() ?? 0) ||
        a.index - b.index,
    )
    .map(({ order }) => order);
}
