import { describe, expect, it } from "vitest";
import {
  canTransition,
  isWorkOrderLocked,
  isWorkOrderStatus,
  nextStatuses,
  readWorkOrderStatusFilter,
  statusActions,
  WORK_ORDER_STATUS_FILTER_VALUES,
  WORK_ORDER_STATUSES,
  WORK_ORDER_TRANSITIONS,
  type WorkOrderStatus,
  workOrdersByStatusHref,
  workOrderStatusSchema,
} from "./work-order-status";
import { WORK_ORDER_STATUS_LABELS } from "./work-orders";

/** Las transiciones de D-28, escritas a mano para comprobar la tabla. */
const VALID: ReadonlyArray<[WorkOrderStatus, WorkOrderStatus]> = [
  ["quoted", "approved"],
  ["quoted", "rejected"],
  ["approved", "in_progress"],
  ["in_progress", "ready"],
  ["ready", "delivered"],
];

describe("WORK_ORDER_STATUSES", () => {
  it("son los seis estados de la base de datos, en el orden del ciclo", () => {
    expect(WORK_ORDER_STATUSES).toEqual([
      "quoted",
      "approved",
      "rejected",
      "in_progress",
      "ready",
      "delivered",
    ]);
  });

  it("cada estado tiene su nombre en español y su fila en la tabla de transiciones", () => {
    expect(Object.keys(WORK_ORDER_STATUS_LABELS).sort()).toEqual([...WORK_ORDER_STATUSES].sort());
    expect(Object.keys(WORK_ORDER_TRANSITIONS).sort()).toEqual([...WORK_ORDER_STATUSES].sort());
  });
});

describe("canTransition", () => {
  it.each(VALID)("permite pasar de %s a %s", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it("no permite ningún otro par de estados (saltos, vuelta atrás ni el mismo estado)", () => {
    for (const from of WORK_ORDER_STATUSES) {
      for (const to of WORK_ORDER_STATUSES) {
        const expected = VALID.some(([validFrom, validTo]) => validFrom === from && validTo === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected);
      }
    }
  });

  it.each([
    ["quoted", "delivered", "salto hasta el final"],
    ["quoted", "in_progress", "salto sin aceptar"],
    ["approved", "ready", "salto sin pasar por taller"],
    ["ready", "in_progress", "vuelta atrás"],
    ["delivered", "quoted", "reabrir una entregada"],
    ["rejected", "approved", "aceptar una rechazada"],
    ["approved", "rejected", "rechazar una ya aceptada"],
  ] as const)("no permite %s → %s (%s)", (from, to, reason) => {
    expect(canTransition(from, to), reason).toBe(false);
  });

  it.each(WORK_ORDER_STATUSES)("quedarse en %s no es una transición", (status) => {
    expect(canTransition(status, status)).toBe(false);
  });

  it.each([
    ["", "approved"],
    ["quoted", ""],
    ["presupuestada", "aceptada"],
    ["QUOTED", "APPROVED"],
    ["quoted", "cancelled"],
    ["toString", "approved"],
    ["constructor", "quoted"],
  ])("con estados desconocidos (%j → %j) siempre es false", (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });
});

describe("nextStatuses", () => {
  it("devuelve los estados siguientes de cada estado", () => {
    expect(nextStatuses("quoted")).toEqual(["approved", "rejected"]);
    expect(nextStatuses("approved")).toEqual(["in_progress"]);
    expect(nextStatuses("in_progress")).toEqual(["ready"]);
    expect(nextStatuses("ready")).toEqual(["delivered"]);
  });

  it("no hay nada después de entregada o rechazada, ni de un estado desconocido", () => {
    expect(nextStatuses("delivered")).toEqual([]);
    expect(nextStatuses("rejected")).toEqual([]);
    expect(nextStatuses("")).toEqual([]);
    expect(nextStatuses("hasOwnProperty")).toEqual([]);
  });
});

describe("isWorkOrderLocked", () => {
  it("bloquea las órdenes entregadas y las rechazadas", () => {
    expect(isWorkOrderLocked("delivered")).toBe(true);
    expect(isWorkOrderLocked("rejected")).toBe(true);
  });

  it.each(["quoted", "approved", "in_progress", "ready"])("%s se puede editar", (status) => {
    expect(isWorkOrderLocked(status)).toBe(false);
  });

  it("un estado desconocido se trata como bloqueado", () => {
    expect(isWorkOrderLocked("")).toBe(true);
    expect(isWorkOrderLocked("cancelled")).toBe(true);
  });

  it("los estados bloqueados son justo los que no tienen transiciones", () => {
    for (const status of WORK_ORDER_STATUSES) {
      expect(isWorkOrderLocked(status), status).toBe(nextStatuses(status).length === 0);
    }
  });
});

describe("isWorkOrderStatus y workOrderStatusSchema", () => {
  it("aceptan los seis estados", () => {
    for (const status of WORK_ORDER_STATUSES) {
      expect(isWorkOrderStatus(status)).toBe(true);
      expect(workOrderStatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it.each<unknown>(["", "Quoted", "entregada", "valueOf", null, undefined, 3])(
    "rechazan valores que no son un estado (%j)",
    (value) => {
      expect(isWorkOrderStatus(value)).toBe(false);
      expect(workOrderStatusSchema.safeParse(value).success).toBe(false);
    },
  );

  it("el error está en español", () => {
    const result = workOrderStatusSchema.safeParse("otro");
    expect(result.error?.issues[0]?.message).toBe("El estado no es válido.");
  });
});

describe("statusActions", () => {
  it("presupuestada: aceptar sin confirmación y rechazar con confirmación", () => {
    const actions = statusActions("quoted");
    expect(actions.map(({ to, label }) => [to, label])).toEqual([
      ["approved", "Aceptar presupuesto"],
      ["rejected", "Rechazar presupuesto"],
    ]);
    expect(actions[0]?.confirmation).toBeNull();
    expect(actions[1]?.confirmation?.confirmLabel).toBe("Sí, rechazar presupuesto");
  });

  it("aceptada, en taller y lista: una sola acción; solo entregar pide confirmación", () => {
    expect(statusActions("approved")).toEqual([
      { to: "in_progress", label: "Pasar a taller", confirmation: null },
    ]);
    expect(statusActions("in_progress")).toEqual([
      { to: "ready", label: "Marcar como lista", confirmation: null },
    ]);
    const [deliver] = statusActions("ready");
    expect(deliver?.to).toBe("delivered");
    expect(deliver?.label).toBe("Entregar");
    expect(deliver?.confirmation?.confirmLabel).toBe("Sí, entregar");
  });

  it("piden confirmación justo las acciones que bloquean la orden", () => {
    for (const from of WORK_ORDER_STATUSES) {
      for (const action of statusActions(from)) {
        expect(action.confirmation !== null, `${from} → ${action.to}`).toBe(
          isWorkOrderLocked(action.to),
        );
      }
    }
  });

  it("entregada, rechazada o un estado desconocido no ofrecen acciones", () => {
    expect(statusActions("delivered")).toEqual([]);
    expect(statusActions("rejected")).toEqual([]);
    expect(statusActions("otro")).toEqual([]);
  });

  it("hay una acción por cada transición válida", () => {
    for (const from of WORK_ORDER_STATUSES) {
      expect(statusActions(from).map((action) => action.to)).toEqual(nextStatuses(from));
    }
  });
});

describe("filtro por estado del listado de órdenes", () => {
  const EXPECTED: ReadonlyArray<[string, WorkOrderStatus]> = [
    ["presupuestada", "quoted"],
    ["aceptada", "approved"],
    ["rechazada", "rejected"],
    ["en-taller", "in_progress"],
    ["lista", "ready"],
    ["entregada", "delivered"],
  ];

  it("cada estado tiene su valor en español, distinto de los demás", () => {
    expect(Object.keys(WORK_ORDER_STATUS_FILTER_VALUES).sort()).toEqual(
      [...WORK_ORDER_STATUSES].sort(),
    );
    expect(new Set(Object.values(WORK_ORDER_STATUS_FILTER_VALUES)).size).toBe(
      WORK_ORDER_STATUSES.length,
    );
  });

  it("lee cada valor válido como su estado", () => {
    for (const [value, status] of EXPECTED) {
      expect(readWorkOrderStatusFilter(value)).toBe(status);
    }
  });

  it("ignora espacios en los extremos y mayúsculas, y si llega repetido usa el primero", () => {
    expect(readWorkOrderStatusFilter("  En-Taller ")).toBe("in_progress");
    expect(readWorkOrderStatusFilter(["lista", "entregada"])).toBe("ready");
  });

  it("sin filtro o con un valor no válido devuelve null (se listan todas)", () => {
    expect(readWorkOrderStatusFilter(undefined)).toBeNull();
    expect(readWorkOrderStatusFilter("")).toBeNull();
    expect(readWorkOrderStatusFilter("   ")).toBeNull();
    expect(readWorkOrderStatusFilter([])).toBeNull();
    // Los nombres internos de la base de datos no se aceptan en la dirección.
    expect(readWorkOrderStatusFilter("quoted")).toBeNull();
    expect(readWorkOrderStatusFilter("in_progress")).toBeNull();
    expect(readWorkOrderStatusFilter("en taller")).toBeNull();
    expect(readWorkOrderStatusFilter("toString")).toBeNull();
    expect(readWorkOrderStatusFilter("constructor")).toBeNull();
    expect(readWorkOrderStatusFilter("x".repeat(10_000))).toBeNull();
  });

  it("la dirección del listado filtrado se lee de vuelta como el mismo estado", () => {
    expect(workOrdersByStatusHref("in_progress")).toBe("/work-orders?estado=en-taller");
    expect(workOrdersByStatusHref("quoted")).toBe("/work-orders?estado=presupuestada");
    for (const status of WORK_ORDER_STATUSES) {
      const url = new URL(workOrdersByStatusHref(status), "http://localhost");
      expect(url.pathname).toBe("/work-orders");
      expect(readWorkOrderStatusFilter(url.searchParams.get("estado") ?? undefined)).toBe(status);
    }
  });
});
