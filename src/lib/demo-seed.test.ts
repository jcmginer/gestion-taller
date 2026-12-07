import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { customerSchema } from "./customers";
import {
  countDemoWorkOrdersByStatus,
  currentDemoStatus,
  DEMO_CUSTOMERS,
  DEMO_PASSWORD_MIN_LENGTH,
  DEMO_VEHICLES,
  DEMO_WORK_ORDERS,
  DEMO_WORKSHOP,
  DEMO_WORKSHOP_NAME,
  type DemoWorkOrder,
  decideExistingUser,
  DEMO_USER_MARK,
  demoMomentToDate,
  isDemoUser,
  fitDemoTimeline,
  madridWallTime,
  parseClockTime,
  planDemoWorkOrders,
  readDemoSeedConfig,
} from "./demo-seed";
import { hundredthsToInput } from "./decimal";
import { centsToInput } from "./money";
import { vehicleSchema } from "./vehicles";
import { canTransition, WORK_ORDER_STATUSES } from "./work-order-status";
import { workOrderLineSchema } from "./work-orders";
import { workshopSettingsSchema } from "./workshops";

// Credenciales inventadas en cada ejecución: ninguna clave ni contraseña escrita en la prueba.
const secretKey = randomUUID();
const password = randomUUID();
const email = `demo-${randomUUID()}@example.test`;

const REMOTE_URL = "https://demo-no-local.example.com";
const LOCAL_URL = "http://127.0.0.1:54321";

const fullEnv = {
  SUPABASE_URL: LOCAL_URL,
  SUPABASE_SECRET_KEY: secretKey,
  DEMO_USER_EMAIL: email,
  DEMO_USER_PASSWORD: password,
};

const localSupabase = () => ({ url: LOCAL_URL, secretKey });
const noLocalSupabase = () => {
  throw new Error("no debería leerse Supabase local");
};

function configError(
  env: Record<string, string | undefined>,
  args: string[] = [],
  readLocal = noLocalSupabase,
): string {
  const result = readDemoSeedConfig(env, args, readLocal);
  if (result.ok) {
    throw new Error("se esperaba un error de configuración");
  }
  return result.error;
}

describe("readDemoSeedConfig", () => {
  it("con todo contra Supabase local, no pide confirmación", () => {
    expect(readDemoSeedConfig(fullEnv, [], noLocalSupabase)).toEqual({
      ok: true,
      config: {
        supabaseUrl: LOCAL_URL,
        secretKey,
        email,
        password,
        recreate: false,
        local: true,
      },
    });
  });

  it("sin variables de entorno, se detiene y dice cuáles faltan", () => {
    const error = configError({});
    expect(error).toContain(
      "Faltan variables de entorno: SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_USER_EMAIL, DEMO_USER_PASSWORD.",
    );
  });

  it("trata como ausentes las variables vacías o con solo espacios", () => {
    const error = configError({ ...fullEnv, SUPABASE_SECRET_KEY: "   ", DEMO_USER_EMAIL: "" });
    expect(error).toContain("Faltan variables de entorno: SUPABASE_SECRET_KEY, DEMO_USER_EMAIL.");
  });

  it("recorta los espacios de la URL, la clave y el email", () => {
    const result = readDemoSeedConfig(
      { ...fullEnv, SUPABASE_URL: ` ${LOCAL_URL} `, DEMO_USER_EMAIL: ` ${email} ` },
      [],
      noLocalSupabase,
    );
    expect(result.ok && result.config.supabaseUrl).toBe(LOCAL_URL);
    expect(result.ok && result.config.email).toBe(email);
  });

  it(`exige una contraseña de al menos ${DEMO_PASSWORD_MIN_LENGTH} caracteres`, () => {
    const short = "x".repeat(DEMO_PASSWORD_MIN_LENGTH - 1);
    expect(configError({ ...fullEnv, DEMO_USER_PASSWORD: short })).toContain(
      `al menos ${DEMO_PASSWORD_MIN_LENGTH} caracteres`,
    );
    const exact = "x".repeat(DEMO_PASSWORD_MIN_LENGTH);
    expect(
      readDemoSeedConfig({ ...fullEnv, DEMO_USER_PASSWORD: exact }, [], noLocalSupabase).ok,
    ).toBe(true);
  });

  it("rechaza una URL que no es http(s)", () => {
    expect(configError({ ...fullEnv, SUPABASE_URL: "no es una url" })).toContain(
      "La URL de Supabase no es válida",
    );
    expect(configError({ ...fullEnv, SUPABASE_URL: "ftp://127.0.0.1" })).toContain(
      "La URL de Supabase no es válida",
    );
  });

  it("con un destino no local y sin confirmación, se detiene y muestra la URL", () => {
    const error = configError({ ...fullEnv, SUPABASE_URL: REMOTE_URL });
    expect(error).toContain(`el destino no es Supabase local, es ${REMOTE_URL}`);
    expect(error).toContain(`--confirmar-destino=${REMOTE_URL}`);
  });

  it("no acepta una confirmación de otro destino", () => {
    const error = configError({ ...fullEnv, SUPABASE_URL: REMOTE_URL }, [
      "--confirmar-destino=https://otro.example.com",
    ]);
    expect(error).toContain("no coincide con el destino");
    expect(
      configError({ ...fullEnv, SUPABASE_URL: REMOTE_URL }, ["--confirmar-destino="]),
    ).toContain("no coincide con el destino");
  });

  it("con la confirmación del mismo destino, sigue (aunque cambie la barra final)", () => {
    const result = readDemoSeedConfig(
      { ...fullEnv, SUPABASE_URL: REMOTE_URL },
      [`--confirmar-destino=${REMOTE_URL}/`],
      noLocalSupabase,
    );
    expect(result.ok && result.config).toMatchObject({ supabaseUrl: REMOTE_URL, local: false });
  });

  it("no cuela como local un host que solo lo parece", () => {
    expect(
      configError({ ...fullEnv, SUPABASE_URL: "http://localhost.example.com:54321" }),
    ).toContain("no es Supabase local");
  });

  it("--recrear pide borrar y recrear el usuario de demo", () => {
    const result = readDemoSeedConfig(fullEnv, ["--recrear"], noLocalSupabase);
    expect(result.ok && result.config.recreate).toBe(true);
  });

  it("--local toma URL y clave de Supabase local y solo exige email y contraseña", () => {
    const result = readDemoSeedConfig(
      { DEMO_USER_EMAIL: email, DEMO_USER_PASSWORD: password, SUPABASE_URL: REMOTE_URL },
      ["--local"],
      localSupabase,
    );
    expect(result.ok && result.config).toMatchObject({
      supabaseUrl: LOCAL_URL,
      secretKey,
      local: true,
    });
    expect(configError({}, ["--local"])).toContain(
      "Faltan variables de entorno: DEMO_USER_EMAIL, DEMO_USER_PASSWORD.",
    );
  });

  it("--local se detiene con el mensaje de Supabase local si no está en marcha", () => {
    const error = configError(
      { DEMO_USER_EMAIL: email, DEMO_USER_PASSWORD: password },
      ["--local"],
      () => {
        throw new Error("Supabase local no está en marcha.");
      },
    );
    expect(error).toBe("Supabase local no está en marcha.");
  });

  it("rechaza las opciones desconocidas", () => {
    expect(configError(fullEnv, ["--produccion"])).toContain("Opción desconocida: «--produccion»");
  });
});

describe("datos de la demo", () => {
  it("el taller se llama «Taller Demo» y tiene todos sus datos válidos y rellenos", () => {
    expect(DEMO_WORKSHOP.name).toBe(DEMO_WORKSHOP_NAME);
    const parsed = workshopSettingsSchema.parse({
      name: DEMO_WORKSHOP.name,
      taxId: DEMO_WORKSHOP.tax_id,
      hourlyRate: centsToInput(DEMO_WORKSHOP.default_hourly_rate_cents),
      address: DEMO_WORKSHOP.address,
      phone: DEMO_WORKSHOP.phone,
      email: DEMO_WORKSHOP.email,
    });
    expect(parsed).toEqual({
      name: DEMO_WORKSHOP.name,
      taxId: DEMO_WORKSHOP.tax_id,
      hourlyRate: DEMO_WORKSHOP.default_hourly_rate_cents,
      address: DEMO_WORKSHOP.address,
      phone: DEMO_WORKSHOP.phone,
      email: DEMO_WORKSHOP.email,
    });
  });

  it("los teléfonos son 790 00 01 NN (fuera de los rangos de móvil y fijo) y no se repiten", () => {
    const phones = [DEMO_WORKSHOP.phone, ...DEMO_CUSTOMERS.map((customer) => customer.phone)];
    for (const phone of phones) {
      expect(phone).toMatch(/^7900001\d{2}$/);
    }
    expect(new Set(phones).size).toBe(phones.length);
  });

  it("los emails son del dominio reservado example.com", () => {
    const emails = [DEMO_WORKSHOP.email, ...DEMO_CUSTOMERS.flatMap((c) => c.email ?? [])];
    for (const address of emails) {
      expect(address).toMatch(/@example\.com$/);
    }
  });

  it("tiene de 8 a 10 clientes, todos válidos y ya normalizados", () => {
    expect(DEMO_CUSTOMERS.length).toBeGreaterThanOrEqual(8);
    expect(DEMO_CUSTOMERS.length).toBeLessThanOrEqual(10);
    expect(new Set(DEMO_CUSTOMERS.map((customer) => customer.key)).size).toBe(
      DEMO_CUSTOMERS.length,
    );
    for (const customer of DEMO_CUSTOMERS) {
      const parsed = customerSchema.parse({
        name: customer.name,
        phone: customer.phone,
        email: customer.email ?? "",
        taxId: customer.taxId ?? "",
        notes: customer.notes ?? "",
      });
      expect(parsed).toEqual({
        name: customer.name,
        phone: customer.phone,
        email: customer.email ?? null,
        taxId: customer.taxId ?? null,
        notes: customer.notes ?? null,
      });
    }
  });

  it("tiene de 10 a 12 vehículos válidos, de clientes de la demo y sin matrículas repetidas", () => {
    expect(DEMO_VEHICLES.length).toBeGreaterThanOrEqual(10);
    expect(DEMO_VEHICLES.length).toBeLessThanOrEqual(12);
    const customerKeys = new Set(DEMO_CUSTOMERS.map((customer) => customer.key));
    for (const vehicle of DEMO_VEHICLES) {
      expect(customerKeys.has(vehicle.customerKey)).toBe(true);
      const parsed = vehicleSchema.parse({
        plate: vehicle.plate,
        make: vehicle.make,
        model: vehicle.model,
        year: String(vehicle.year),
        vin: "",
        mileage: "",
      });
      expect(parsed).toMatchObject({ plate: vehicle.plate, year: vehicle.year });
    }
    expect(new Set(DEMO_VEHICLES.map((vehicle) => vehicle.plate)).size).toBe(DEMO_VEHICLES.length);
    expect(new Set(DEMO_VEHICLES.map((vehicle) => vehicle.key)).size).toBe(DEMO_VEHICLES.length);
  });

  it("las matrículas tienen el formato actual con series X o Y, aún no asignadas", () => {
    for (const vehicle of DEMO_VEHICLES) {
      expect(vehicle.plate).toMatch(/^\d{4}[XY][BCDFGHJKLMNPRSTVWXYZ]{2}$/);
    }
  });

  it("tiene de 12 a 16 órdenes en los seis estados, con varias presupuestadas, en taller y listas", () => {
    expect(DEMO_WORK_ORDERS.length).toBeGreaterThanOrEqual(12);
    expect(DEMO_WORK_ORDERS.length).toBeLessThanOrEqual(16);
    const counts = countDemoWorkOrdersByStatus(DEMO_WORK_ORDERS);
    for (const status of WORK_ORDER_STATUSES) {
      expect(counts[status], status).toBeGreaterThan(0);
    }
    expect(counts.quoted).toBeGreaterThanOrEqual(2);
    expect(counts.in_progress).toBeGreaterThanOrEqual(2);
    expect(counts.ready).toBeGreaterThanOrEqual(2);
  });

  it("cada orden nace presupuestada y su historial solo usa transiciones válidas (D-28)", () => {
    for (const order of DEMO_WORK_ORDERS) {
      expect(order.history[0]?.status, order.description).toBe("quoted");
      for (let i = 1; i < order.history.length; i++) {
        const from = order.history[i - 1]?.status ?? "";
        const to = order.history[i]?.status ?? "";
        expect(canTransition(from, to), `${order.description}: ${from} → ${to}`).toBe(true);
      }
    }
  });

  it("el historial de cada orden va en orden cronológico", () => {
    const now = new Date("2026-11-15T12:00:00Z");
    for (const order of DEMO_WORK_ORDERS) {
      const times = order.history.map((step) => demoMomentToDate(step, now).getTime());
      expect(times, order.description).toEqual([...times].sort((a, b) => a - b));
    }
  });

  it("cada orden es de un vehículo de la demo y tiene líneas válidas (D-31)", () => {
    const vehicleKeys = new Set(DEMO_VEHICLES.map((vehicle) => vehicle.key));
    for (const order of DEMO_WORK_ORDERS) {
      expect(vehicleKeys.has(order.vehicleKey), order.description).toBe(true);
      expect(order.lines.length, order.description).toBeGreaterThan(0);
      for (const line of order.lines) {
        const parsed = workOrderLineSchema(line.kind).parse({
          description: line.description,
          reference: line.reference ?? "",
          quantity: hundredthsToInput(line.quantityHundredths),
          unitPrice: centsToInput(line.unitPriceCents),
        });
        expect(parsed).toEqual({
          description: line.description,
          reference: line.reference ?? null,
          quantity: line.quantityHundredths,
          unitPrice: line.unitPriceCents,
        });
        if (line.kind === "labour") {
          expect(line.reference, line.description).toBeUndefined();
        }
      }
    }
  });

  it("en cada vehículo, cada orden lleva más kilómetros que la anterior (D-30)", () => {
    const now = new Date("2026-11-15T12:00:00Z");
    const lastKm = new Map<string, number>();
    for (const order of planDemoWorkOrders(now)) {
      const previous = lastKm.get(order.vehicleKey);
      if (previous !== undefined) {
        expect(order.mileageKm, order.description).toBeGreaterThan(previous);
      }
      lastKm.set(order.vehicleKey, order.mileageKm);
    }
  });

  it("todos los vehículos tienen alguna orden", () => {
    const withOrders = new Set(DEMO_WORK_ORDERS.map((order) => order.vehicleKey));
    expect(withOrders.size).toBe(DEMO_VEHICLES.length);
  });
});

describe("countDemoWorkOrdersByStatus y currentDemoStatus", () => {
  it("sin órdenes, todos los estados a cero", () => {
    expect(countDemoWorkOrdersByStatus([])).toEqual({
      quoted: 0,
      approved: 0,
      rejected: 0,
      in_progress: 0,
      ready: 0,
      delivered: 0,
    });
  });

  it("cuenta cada orden por el último paso de su historial", () => {
    const orders: Pick<DemoWorkOrder, "history">[] = [
      { history: [{ status: "quoted", daysAgo: 1, time: "10:00" }] },
      {
        history: [
          { status: "quoted", daysAgo: 2, time: "10:00" },
          { status: "rejected", daysAgo: 1, time: "10:00" },
        ],
      },
    ];
    expect(countDemoWorkOrdersByStatus(orders)).toMatchObject({ quoted: 1, rejected: 1 });
    expect(currentDemoStatus(orders[1] ?? { history: [] })).toBe("rejected");
  });

  it("una orden sin historial es un error de los datos", () => {
    expect(() => currentDemoStatus({ history: [] })).toThrow("al menos el alta");
  });
});

describe("parseClockTime", () => {
  it("lee horas de 00:00 a 23:59", () => {
    expect(parseClockTime("00:00")).toEqual({ hours: 0, minutes: 0 });
    expect(parseClockTime("09:05")).toEqual({ hours: 9, minutes: 5 });
    expect(parseClockTime("23:59")).toEqual({ hours: 23, minutes: 59 });
  });

  it("rechaza horas mal escritas o fuera de rango", () => {
    for (const value of ["", "9:05", "24:00", "12:60", "12-30", " 10:00"]) {
      expect(() => parseClockTime(value), value).toThrow("Hora no válida");
    }
  });
});

describe("madridWallTime y demoMomentToDate", () => {
  it("convierte la hora de España a UTC en invierno (+1) y en verano (+2)", () => {
    expect(madridWallTime(2026, 1, 15, 9, 30).toISOString()).toBe("2026-01-15T08:30:00.000Z");
    expect(madridWallTime(2026, 7, 15, 9, 30).toISOString()).toBe("2026-07-15T07:30:00.000Z");
  });

  it("admite días desbordados (el día 0 es el último del mes anterior)", () => {
    expect(madridWallTime(2026, 3, 0, 12, 0).toISOString()).toBe("2026-02-28T11:00:00.000Z");
  });

  it("cuenta los días en el calendario de España, también cruzando el cambio de hora", () => {
    // 30 de octubre de 2026 a las 10:00 en España (horario de invierno: UTC+1).
    const now = new Date("2026-10-30T09:00:00Z");
    expect(demoMomentToDate({ daysAgo: 0, time: "08:15" }, now).toISOString()).toBe(
      "2026-10-30T07:15:00.000Z",
    );
    // El cambio de hora fue el domingo 25 de madrugada: ese día ya es UTC+1 y el 24, UTC+2.
    expect(demoMomentToDate({ daysAgo: 5, time: "08:15" }, now).toISOString()).toBe(
      "2026-10-25T07:15:00.000Z",
    );
    expect(demoMomentToDate({ daysAgo: 6, time: "08:15" }, now).toISOString()).toBe(
      "2026-10-24T06:15:00.000Z",
    );
    // A las 00:30 del 1 de enero en España aún es 31 de diciembre en UTC.
    const newYear = new Date("2026-12-31T23:30:00Z");
    expect(demoMomentToDate({ daysAgo: 1, time: "12:00" }, newYear).toISOString()).toBe(
      "2026-12-31T11:00:00.000Z",
    );
  });

  it("rechaza días negativos o con decimales", () => {
    const now = new Date("2026-11-15T12:00:00Z");
    expect(() => demoMomentToDate({ daysAgo: -1, time: "10:00" }, now)).toThrow("Días no válidos");
    expect(() => demoMomentToDate({ daysAgo: 1.5, time: "10:00" }, now)).toThrow("Días no válidos");
  });
});

describe("fitDemoTimeline", () => {
  const minute = 60_000;

  it("sin instantes, no devuelve nada", () => {
    expect(fitDemoTimeline([], new Date("2026-11-15T12:00:00Z"))).toEqual([]);
  });

  it("deja igual un calendario ya en el pasado y dentro del año", () => {
    const now = new Date("2026-11-15T12:00:00Z");
    const instants = [new Date("2026-11-01T09:00:00Z"), new Date("2026-11-02T09:00:00Z")];
    expect(fitDemoTimeline(instants, now)).toEqual(instants);
  });

  it("acerca a `now` lo que quedaría en el futuro, sin desordenarlo", () => {
    const now = new Date("2026-11-15T08:00:00Z");
    const fitted = fitDemoTimeline(
      [
        new Date("2026-11-15T07:00:00Z"),
        new Date("2026-11-15T09:00:00Z"),
        new Date("2026-11-15T10:00:00Z"),
      ],
      now,
    );
    expect(fitted.map((date) => date.toISOString())).toEqual([
      "2026-11-15T07:00:00.000Z",
      new Date(now.getTime() - minute).toISOString(),
      now.toISOString(),
    ]);
  });

  it("no deja nada antes del 1 de enero del año actual en España", () => {
    // 2 de enero de 2027 a las 10:00 en España.
    const now = new Date("2027-01-02T09:00:00Z");
    const yearStart = new Date("2026-12-31T23:00:00Z");
    const fitted = fitDemoTimeline(
      [
        new Date("2026-12-20T09:00:00Z"),
        new Date("2026-12-28T09:00:00Z"),
        new Date("2027-01-01T12:00:00Z"),
      ],
      now,
    );
    expect(fitted.map((date) => date.toISOString())).toEqual([
      yearStart.toISOString(),
      new Date(yearStart.getTime() + minute).toISOString(),
      "2027-01-01T12:00:00.000Z",
    ]);
  });

  it("los instantes iguales quedan separados por un minuto", () => {
    const now = new Date("2026-11-15T12:00:00Z");
    const same = new Date("2026-11-10T09:00:00Z");
    const fitted = fitDemoTimeline([same, same], now);
    expect((fitted[1]?.getTime() ?? 0) - (fitted[0]?.getTime() ?? 0)).toBe(minute);
  });

  it("rechaza instantes desordenados", () => {
    expect(() =>
      fitDemoTimeline(
        [new Date("2026-11-02T09:00:00Z"), new Date("2026-11-01T09:00:00Z")],
        new Date("2026-11-15T12:00:00Z"),
      ),
    ).toThrow("orden cronológico");
  });
});

describe("planDemoWorkOrders", () => {
  it("ordena las órdenes por su alta y fecha cada paso del historial en el pasado", () => {
    const now = new Date("2026-12-04T11:00:00Z");
    const planned = planDemoWorkOrders(now);
    expect(planned).toHaveLength(DEMO_WORK_ORDERS.length);

    const openings = planned.map((order) => order.history[0]?.at.getTime() ?? 0);
    expect(openings).toEqual([...openings].sort((a, b) => a - b));
    for (const order of planned) {
      const times = order.history.map((step) => step.at.getTime());
      expect(times).toEqual([...times].sort((a, b) => a - b));
      for (const time of times) {
        expect(time).toBeLessThanOrEqual(now.getTime());
      }
    }
    // Las mismas órdenes, con los mismos estados.
    expect(countDemoWorkOrdersByStatus(planned)).toEqual(
      countDemoWorkOrdersByStatus(DEMO_WORK_ORDERS),
    );
    // La más antigua se abrió hace 34 días, a las 09:10 en España.
    expect(planned[0]?.history[0]?.at.toISOString()).toBe("2026-10-31T08:10:00.000Z");
  });

  it("a primera hora, lo de hoy queda como mucho en `now`", () => {
    // 4 de diciembre a las 07:00 en España: la orden lista «hoy a las 09:30» aún no habría llegado.
    const now = new Date("2026-12-04T06:00:00Z");
    for (const order of planDemoWorkOrders(now)) {
      for (const step of order.history) {
        expect(step.at.getTime()).toBeLessThanOrEqual(now.getTime());
      }
    }
  });

  it("a principios de año, todas las fechas quedan en el año actual", () => {
    const now = new Date("2027-01-03T09:00:00Z");
    const yearStart = new Date("2026-12-31T23:00:00Z").getTime();
    for (const order of planDemoWorkOrders(now)) {
      for (const step of order.history) {
        expect(step.at.getTime()).toBeGreaterThanOrEqual(yearStart);
        expect(step.at.getTime()).toBeLessThanOrEqual(now.getTime());
      }
    }
  });

  it("con una lista vacía, no planifica nada", () => {
    expect(planDemoWorkOrders(new Date(), [])).toEqual([]);
  });
});

describe("isDemoUser", () => {
  it("solo reconoce la marca de demo con el valor true", () => {
    expect(isDemoUser(DEMO_USER_MARK)).toBe(true);
    expect(isDemoUser({ provider: "email", demo: true })).toBe(true);
    expect(isDemoUser({})).toBe(false);
    expect(isDemoUser({ demo: "true" })).toBe(false);
    expect(isDemoUser({ demo: 1 })).toBe(false);
    expect(isDemoUser({ demo: false })).toBe(false);
    expect(isDemoUser(null)).toBe(false);
    expect(isDemoUser(undefined)).toBe(false);
    expect(isDemoUser("demo")).toBe(false);
  });
});

describe("decideExistingUser", () => {
  const id = randomUUID();

  it("si nadie tiene el email, se crea el usuario de demo (con o sin --recrear)", () => {
    expect(decideExistingUser(null, false)).toEqual({ action: "create" });
    expect(decideExistingUser(null, true)).toEqual({ action: "create" });
  });

  it("un usuario sin la marca de demo no se toca nunca, tampoco con --recrear", () => {
    for (const appMetadata of [{}, { provider: "email" }, { demo: "true" }, null]) {
      for (const recreate of [false, true]) {
        const decision = decideExistingUser({ id, appMetadata }, recreate);
        expect(decision.action).toBe("stop");
        expect(decision.action === "stop" && decision.error).toContain(
          "no es el usuario de demo: no se toca",
        );
      }
    }
  });

  it("el usuario de demo sin --recrear se deja como está, para no duplicar", () => {
    const decision = decideExistingUser({ id, appMetadata: DEMO_USER_MARK }, false);
    expect(decision.action).toBe("stop");
    expect(decision.action === "stop" && decision.error).toContain("El usuario de demo ya existe");
    expect(decision.action === "stop" && decision.error).toContain("--recrear");
  });

  it("el usuario de demo con --recrear se borra y se vuelve a crear", () => {
    expect(decideExistingUser({ id, appMetadata: DEMO_USER_MARK }, true)).toEqual({
      action: "recreate",
      userId: id,
    });
  });
});
