import { describe, expect, it } from "vitest";
import {
  QUOTE_VALIDITY_TEXT,
  REJECTED_QUOTE_MARK,
  showsWorkshopEntryDate,
  workOrderDocumentMark,
  workOrderDocumentKind,
  workOrderDocumentTitle,
  workOrderDocumentValidity,
} from "./work-order-document";
import { WORK_ORDER_STATUSES, type WorkOrderStatus } from "./work-order-status";

const QUOTE_STATUSES: WorkOrderStatus[] = ["quoted", "approved", "rejected"];
const REPAIR_ORDER_STATUSES: WorkOrderStatus[] = ["in_progress", "ready", "delivered"];

describe("workOrderDocumentKind", () => {
  it("presupuestada, aceptada y rechazada se imprimen como presupuesto", () => {
    for (const status of QUOTE_STATUSES) {
      expect(workOrderDocumentKind(status), status).toBe("quote");
    }
  });

  it("en taller, lista y entregada se imprimen como orden de reparación", () => {
    for (const status of REPAIR_ORDER_STATUSES) {
      expect(workOrderDocumentKind(status), status).toBe("repair_order");
    }
  });

  it("cubre todos los estados de la base de datos", () => {
    expect([...QUOTE_STATUSES, ...REPAIR_ORDER_STATUSES].sort()).toEqual(
      [...WORK_ORDER_STATUSES].sort(),
    );
  });

  it("rechaza un estado desconocido", () => {
    // Lo que llegara de la base de datos con un estado que este código no conoce.
    const unknownStatus: string = "cancelled";
    expect(() => workOrderDocumentKind(unknownStatus as WorkOrderStatus)).toThrow(RangeError);
  });
});

describe("workOrderDocumentTitle", () => {
  it("da el título según el estado", () => {
    for (const status of QUOTE_STATUSES) {
      expect(workOrderDocumentTitle(status), status).toBe("Presupuesto");
    }
    for (const status of REPAIR_ORDER_STATUSES) {
      expect(workOrderDocumentTitle(status), status).toBe("Orden de reparación");
    }
  });
});

describe("workOrderDocumentValidity", () => {
  it("solo el presupuesto presupuestado o aceptado lleva la validez de 30 días", () => {
    expect(QUOTE_VALIDITY_TEXT).toBe("Válido 30 días desde la fecha del presupuesto");
    for (const status of ["quoted", "approved"] as const) {
      expect(workOrderDocumentValidity(status), status).toBe(QUOTE_VALIDITY_TEXT);
    }
  });

  it("ni el presupuesto rechazado ni la orden de reparación llevan validez", () => {
    for (const status of ["rejected", ...REPAIR_ORDER_STATUSES] as const) {
      expect(workOrderDocumentValidity(status), status).toBeNull();
    }
  });
});

describe("workOrderDocumentMark", () => {
  it("el presupuesto rechazado lleva la marca «Rechazado»", () => {
    expect(REJECTED_QUOTE_MARK).toBe("Rechazado");
    expect(workOrderDocumentMark("rejected")).toBe("Rechazado");
  });

  it("ningún otro estado lleva marca", () => {
    for (const status of WORK_ORDER_STATUSES.filter((status) => status !== "rejected")) {
      expect(workOrderDocumentMark(status), status).toBeNull();
    }
  });
});

describe("showsWorkshopEntryDate", () => {
  it("solo la orden de reparación muestra la fecha de entrada en taller", () => {
    for (const status of QUOTE_STATUSES) {
      expect(showsWorkshopEntryDate(status), status).toBe(false);
    }
    for (const status of REPAIR_ORDER_STATUSES) {
      expect(showsWorkshopEntryDate(status), status).toBe(true);
    }
  });
});
