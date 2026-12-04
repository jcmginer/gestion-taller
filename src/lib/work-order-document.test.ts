import { describe, expect, it } from "vitest";
import {
  QUOTE_VALIDITY_TEXT,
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
  it("solo el presupuesto lleva la validez de 30 días", () => {
    expect(QUOTE_VALIDITY_TEXT).toBe("Válido 30 días desde la fecha del presupuesto");
    for (const status of QUOTE_STATUSES) {
      expect(workOrderDocumentValidity(status), status).toBe(QUOTE_VALIDITY_TEXT);
    }
    for (const status of REPAIR_ORDER_STATUSES) {
      expect(workOrderDocumentValidity(status), status).toBeNull();
    }
  });
});
