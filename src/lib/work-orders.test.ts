import { describe, expect, it } from "vitest";
import {
  calculateTotals,
  divideRoundingHalfUp,
  formatLineQuantity,
  formatWorkOrderCount,
  formatWorkOrderNumber,
  LINE_KIND_LABELS,
  lineAmountCents,
  parseQuantity,
  readWorkOrderFormValues,
  readWorkOrderLineFormValues,
  WORK_ORDER_STATUS_LABELS,
  workOrderLineSchema,
  workOrderSchema,
} from "./work-orders";

describe("formatWorkOrderNumber", () => {
  it("escribe OR-AAAA-NNNN con el número en 4 cifras", () => {
    expect(formatWorkOrderNumber(2026, 1)).toBe("OR-2026-0001");
    expect(formatWorkOrderNumber(2026, 42)).toBe("OR-2026-0042");
    expect(formatWorkOrderNumber(2027, 9999)).toBe("OR-2027-9999");
  });

  it("no corta los números de más de 4 cifras", () => {
    expect(formatWorkOrderNumber(2026, 12345)).toBe("OR-2026-12345");
  });

  it("rechaza números que no son enteros positivos", () => {
    expect(() => formatWorkOrderNumber(2026, 0)).toThrow(RangeError);
    expect(() => formatWorkOrderNumber(2026, 1.5)).toThrow(RangeError);
    expect(() => formatWorkOrderNumber(2026.5, 1)).toThrow(RangeError);
  });
});

describe("divideRoundingHalfUp", () => {
  it("redondea al entero más cercano", () => {
    expect(divideRoundingHalfUp(1234, 100)).toBe(12);
    expect(divideRoundingHalfUp(1251, 100)).toBe(13);
    expect(divideRoundingHalfUp(1249, 100)).toBe(12);
  });

  it("en el empate exacto (medio) redondea hacia arriba", () => {
    expect(divideRoundingHalfUp(1250, 100)).toBe(13);
    expect(divideRoundingHalfUp(50, 100)).toBe(1);
    expect(divideRoundingHalfUp(5, 10)).toBe(1);
    expect(divideRoundingHalfUp(3, 2)).toBe(2);
  });

  it("cero y divisiones exactas", () => {
    expect(divideRoundingHalfUp(0, 100)).toBe(0);
    expect(divideRoundingHalfUp(4500, 100)).toBe(45);
    expect(divideRoundingHalfUp(49, 100)).toBe(0);
  });

  it("es exacto con enteros grandes", () => {
    expect(divideRoundingHalfUp(99_999_999 * 999_999, 100)).toBe(999_998_990_000);
    expect(divideRoundingHalfUp(Number.MAX_SAFE_INTEGER, 100)).toBe(90_071_992_547_410);
  });

  it("rechaza valores negativos, no enteros o divisores no válidos", () => {
    expect(() => divideRoundingHalfUp(-1, 100)).toThrow(RangeError);
    expect(() => divideRoundingHalfUp(1.5, 100)).toThrow(RangeError);
    expect(() => divideRoundingHalfUp(10, 0)).toThrow(RangeError);
    expect(() => divideRoundingHalfUp(10, -2)).toThrow(RangeError);
    expect(() => divideRoundingHalfUp(Number.MAX_SAFE_INTEGER + 1, 100)).toThrow(RangeError);
  });
});

describe("lineAmountCents", () => {
  it("multiplica horas o cantidad por el precio", () => {
    // 1,25 h × 45,00 € = 56,25 €
    expect(lineAmountCents({ quantityHundredths: 125, unitPriceCents: 4500 })).toBe(5625);
    // 4,5 L × 12,90 € = 58,05 €
    expect(lineAmountCents({ quantityHundredths: 450, unitPriceCents: 1290 })).toBe(5805);
    // 2 × 7,99 € = 15,98 €
    expect(lineAmountCents({ quantityHundredths: 200, unitPriceCents: 799 })).toBe(1598);
  });

  it("redondea al céntimo a partir del valor exacto (half-up)", () => {
    // 0,33 × 0,05 € = 0,0165 € → 0,02 €
    expect(lineAmountCents({ quantityHundredths: 33, unitPriceCents: 5 })).toBe(2);
    // 0,5 h × 0,01 € = 0,005 € (medio céntimo) → 0,01 €
    expect(lineAmountCents({ quantityHundredths: 50, unitPriceCents: 1 })).toBe(1);
    // 0,49 × 0,01 € = 0,0049 € → 0,00 €
    expect(lineAmountCents({ quantityHundredths: 49, unitPriceCents: 1 })).toBe(0);
    // 1,15 h × 33,33 € = 38,3295 € → 38,33 €
    expect(lineAmountCents({ quantityHundredths: 115, unitPriceCents: 3333 })).toBe(3833);
    // 0,1 × 0,15 € (0.1 * 0.15 = 0.015000000000000001 en coma flotante) → 0,02 €
    expect(lineAmountCents({ quantityHundredths: 10, unitPriceCents: 15 })).toBe(2);
  });

  it("precio cero da importe cero", () => {
    expect(lineAmountCents({ quantityHundredths: 300, unitPriceCents: 0 })).toBe(0);
  });

  it("calcula el máximo posible sin perder precisión", () => {
    expect(lineAmountCents({ quantityHundredths: 999_999, unitPriceCents: 99_999_999 })).toBe(
      999_998_990_000,
    );
  });

  it("rechaza valores no válidos", () => {
    expect(() => lineAmountCents({ quantityHundredths: -1, unitPriceCents: 100 })).toThrow(
      RangeError,
    );
    expect(() => lineAmountCents({ quantityHundredths: 1.5, unitPriceCents: 100 })).toThrow(
      RangeError,
    );
    expect(() =>
      lineAmountCents({ quantityHundredths: Number.MAX_SAFE_INTEGER, unitPriceCents: 2 }),
    ).toThrow(RangeError);
  });
});

describe("calculateTotals", () => {
  it("sin líneas todo es cero", () => {
    expect(calculateTotals([])).toEqual({ baseCents: 0, vatCents: 0, totalCents: 0 });
  });

  it("base = suma de líneas, IVA 21 % sobre la base y total = base + IVA", () => {
    const totals = calculateTotals([
      { quantityHundredths: 150, unitPriceCents: 4500 }, // 1,5 h × 45 € = 67,50 €
      { quantityHundredths: 450, unitPriceCents: 1290 }, // 4,5 L × 12,90 € = 58,05 €
      { quantityHundredths: 100, unitPriceCents: 2395 }, // 1 × 23,95 € = 23,95 €
    ]);
    // Base 149,50 €; IVA 31,395 € → 31,40 €; total 180,90 €.
    expect(totals).toEqual({ baseCents: 14950, vatCents: 3140, totalCents: 18090 });
  });

  it("redondea cada línea y después el IVA una sola vez sobre la base", () => {
    // Cada línea: 0,33 × 0,05 € = 0,0165 € → 0,02 €. Base 0,06 €, no 0,0495 € → 0,05 €.
    const line = { quantityHundredths: 33, unitPriceCents: 5 };
    const totals = calculateTotals([line, line, line]);
    expect(totals.baseCents).toBe(6);
    // IVA: 0,06 € × 21 % = 0,0126 € → 0,01 €. Sumar el IVA de cada línea daría 0,00 €.
    expect(totals.vatCents).toBe(1);
    expect(totals.totalCents).toBe(7);
  });

  it("el IVA de medio céntimo exacto se redondea hacia arriba", () => {
    // Base 0,50 €: IVA 0,105 € → 0,11 €.
    expect(calculateTotals([{ quantityHundredths: 100, unitPriceCents: 50 }])).toEqual({
      baseCents: 50,
      vatCents: 11,
      totalCents: 61,
    });
    // Base 1,50 €: IVA 0,315 € → 0,32 €.
    expect(calculateTotals([{ quantityHundredths: 100, unitPriceCents: 150 }]).vatCents).toBe(32);
  });

  it("el IVA por debajo de medio céntimo se redondea hacia abajo", () => {
    // Base 0,02 €: IVA 0,0042 € → 0,00 €.
    expect(calculateTotals([{ quantityHundredths: 100, unitPriceCents: 2 }])).toEqual({
      baseCents: 2,
      vatCents: 0,
      totalCents: 2,
    });
  });

  it("líneas a precio cero no suman", () => {
    expect(
      calculateTotals([
        { quantityHundredths: 100, unitPriceCents: 0 },
        { quantityHundredths: 100, unitPriceCents: 10000 },
      ]),
    ).toEqual({ baseCents: 10000, vatCents: 2100, totalCents: 12100 });
  });
});

describe("etiquetas", () => {
  it("cada estado y tipo de línea tiene su nombre en español", () => {
    expect(WORK_ORDER_STATUS_LABELS).toEqual({
      quoted: "Presupuestada",
      approved: "Aceptada",
      rejected: "Rechazada",
      in_progress: "En taller",
      ready: "Lista",
      delivered: "Entregada",
    });
    expect(LINE_KIND_LABELS).toEqual({ labour: "Mano de obra", part: "Recambio" });
  });
});

describe("workOrderSchema", () => {
  const valid = { description: "Ruido al frenar", mileage: "123.456", confirmLowerMileage: "" };

  it("acepta una orden válida y convierte los kilómetros", () => {
    expect(workOrderSchema.parse(valid)).toEqual({
      description: "Ruido al frenar",
      mileage: 123456,
      confirmLowerMileage: false,
    });
    expect(workOrderSchema.parse({ ...valid, mileage: "0", confirmLowerMileage: "on" })).toEqual({
      description: "Ruido al frenar",
      mileage: 0,
      confirmLowerMileage: true,
    });
  });

  it("recorta la descripción", () => {
    expect(workOrderSchema.parse({ ...valid, description: "  Revisión  " }).description).toBe(
      "Revisión",
    );
  });

  it("exige descripción y kilómetros, con mensajes en español", () => {
    const result = workOrderSchema.safeParse({
      description: "   ",
      mileage: "",
      confirmLowerMileage: "",
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toContain("Describe la avería o el trabajo a realizar.");
    expect(messages).toContain("Escribe los kilómetros del vehículo.");
  });

  it("rechaza kilómetros con decimales, negativos o demasiado altos", () => {
    for (const mileage of ["1,5", "-1", "10000000", "abc", "1".repeat(21)]) {
      const result = workOrderSchema.safeParse({ ...valid, mileage });
      expect(result.success, mileage).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(
        "Escribe los kilómetros como un número entero, sin decimales.",
      );
    }
  });

  it("rechaza descripciones de más de 2000 caracteres", () => {
    expect(workOrderSchema.safeParse({ ...valid, description: "a".repeat(2000) }).success).toBe(
      true,
    );
    expect(workOrderSchema.safeParse({ ...valid, description: "a".repeat(2001) }).success).toBe(
      false,
    );
  });

  it("la confirmación solo cuenta si la casilla viene marcada", () => {
    expect(workOrderSchema.parse({ ...valid, confirmLowerMileage: "si" }).confirmLowerMileage).toBe(
      false,
    );
  });
});

describe("readWorkOrderFormValues", () => {
  it("lee los campos como texto y lo que falta como vacío", () => {
    const formData = new FormData();
    formData.set("description", "Cambio de aceite");
    formData.set("mileage", "120000");
    formData.set("confirmLowerMileage", "on");
    expect(readWorkOrderFormValues(formData)).toEqual({
      description: "Cambio de aceite",
      mileage: "120000",
      confirmLowerMileage: "on",
    });
    expect(readWorkOrderFormValues(new FormData())).toEqual({
      description: "",
      mileage: "",
      confirmLowerMileage: "",
    });
  });
});

describe("parseQuantity", () => {
  it("convierte horas y cantidades con coma o punto a centésimas", () => {
    expect(parseQuantity("0,5", "labour")).toEqual({ ok: true, value: 50 });
    expect(parseQuantity("4.5", "part")).toEqual({ ok: true, value: 450 });
    expect(parseQuantity("1,25", "labour")).toEqual({ ok: true, value: 125 });
    expect(parseQuantity("3", "part")).toEqual({ ok: true, value: 300 });
    expect(parseQuantity("0,01", "part")).toEqual({ ok: true, value: 1 });
    expect(parseQuantity("9999,99", "part")).toEqual({ ok: true, value: 999_999 });
  });

  it("explica con claridad por qué no vale, según sean horas o cantidad", () => {
    expect(parseQuantity("", "labour")).toEqual({ ok: false, message: "Escribe las horas." });
    expect(parseQuantity("", "part")).toEqual({ ok: false, message: "Escribe la cantidad." });
    expect(parseQuantity("0", "labour")).toEqual({
      ok: false,
      message: "Las horas tienen que ser más que cero.",
    });
    expect(parseQuantity("0,00", "part")).toEqual({
      ok: false,
      message: "La cantidad tiene que ser más que cero.",
    });
    expect(parseQuantity("-2", "part")).toEqual({
      ok: false,
      message: "La cantidad tiene que ser más que cero.",
    });
    expect(parseQuantity("1,255", "labour")).toEqual({
      ok: false,
      message: "Las horas admiten como mucho 2 decimales (por ejemplo 1,25).",
    });
    expect(parseQuantity("dos", "part")).toEqual({
      ok: false,
      message: "Escribe la cantidad como un número, por ejemplo 4,5.",
    });
    expect(parseQuantity("10000", "labour")).toEqual({
      ok: false,
      message: "Las horas no pueden pasar de 9999,99.",
    });
  });

  it("no admite separador de miles", () => {
    expect(parseQuantity("1.000", "part").ok).toBe(false);
  });
});

describe("workOrderLineSchema", () => {
  const labour = {
    description: "Cambio de pastillas",
    reference: "",
    quantity: "1,5",
    unitPrice: "45",
  };
  const part = {
    description: "Aceite 5W30",
    reference: " ACE-5W30 ",
    quantity: "4,5",
    unitPrice: "12,90",
  };

  it("acepta una línea de mano de obra y convierte horas y precio", () => {
    expect(workOrderLineSchema("labour").parse(labour)).toEqual({
      description: "Cambio de pastillas",
      reference: null,
      quantity: 150,
      unitPrice: 4500,
    });
  });

  it("acepta un recambio con referencia (recortada) y sin ella", () => {
    expect(workOrderLineSchema("part").parse(part)).toEqual({
      description: "Aceite 5W30",
      reference: "ACE-5W30",
      quantity: 450,
      unitPrice: 1290,
    });
    expect(workOrderLineSchema("part").parse({ ...part, reference: "  " }).reference).toBeNull();
  });

  it("la mano de obra no guarda referencia", () => {
    expect(
      workOrderLineSchema("labour").parse({ ...labour, reference: "X1" }).reference,
    ).toBeNull();
  });

  it("exige descripción, horas o cantidad y precio", () => {
    const result = workOrderLineSchema("part").safeParse({
      description: " ",
      reference: "",
      quantity: "",
      unitPrice: "",
    });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((issue) => [issue.path[0], issue.message]);
    expect(fields).toEqual([
      ["description", "Escribe la descripción."],
      ["quantity", "Escribe la cantidad."],
      ["unitPrice", "Escribe el precio."],
    ]);
  });

  it("aplica los límites de longitud", () => {
    const schema = workOrderLineSchema("part");
    expect(schema.safeParse({ ...part, description: "a".repeat(200) }).success).toBe(true);
    expect(schema.safeParse({ ...part, description: "a".repeat(201) }).success).toBe(false);
    expect(schema.safeParse({ ...part, reference: "a".repeat(60) }).success).toBe(true);
    expect(schema.safeParse({ ...part, reference: "a".repeat(61) }).success).toBe(false);
    expect(schema.safeParse({ ...part, quantity: "1".repeat(11) }).success).toBe(false);
  });

  it("rechaza horas o cantidades con más de 2 decimales, cero o negativas", () => {
    for (const quantity of ["0,125", "0", "-1", "abc"]) {
      expect(
        workOrderLineSchema("labour").safeParse({ ...labour, quantity }).success,
        quantity,
      ).toBe(false);
    }
  });

  it("rechaza precios no válidos", () => {
    for (const unitPrice of ["-1", "12,505", "doce", ""]) {
      expect(workOrderLineSchema("part").safeParse({ ...part, unitPrice }).success, unitPrice).toBe(
        false,
      );
    }
  });
});

describe("readWorkOrderLineFormValues", () => {
  it("lee los campos como texto y lo que falta como vacío", () => {
    const formData = new FormData();
    formData.set("description", "Aceite");
    formData.set("quantity", "4,5");
    formData.set("unitPrice", "12,90");
    expect(readWorkOrderLineFormValues(formData)).toEqual({
      description: "Aceite",
      reference: "",
      quantity: "4,5",
      unitPrice: "12,90",
    });
  });
});

describe("formatLineQuantity", () => {
  it("añade «h» a las horas de mano de obra", () => {
    expect(formatLineQuantity("labour", 125)).toBe("1,25 h");
    expect(formatLineQuantity("labour", 50)).toBe("0,5 h");
    expect(formatLineQuantity("labour", 400)).toBe("4 h");
  });

  it("deja la cantidad de los recambios sin unidad", () => {
    expect(formatLineQuantity("part", 450)).toBe("4,5");
    expect(formatLineQuantity("part", 999_999)).toBe("9.999,99");
    expect(formatLineQuantity("part", 0)).toBe("0");
  });

  it("rechaza cantidades que no son centésimas enteras", () => {
    expect(() => formatLineQuantity("part", 1.5)).toThrow(TypeError);
  });
});

describe("formatWorkOrderCount", () => {
  it("usa singular solo para una orden", () => {
    expect(formatWorkOrderCount(0)).toBe("0 órdenes");
    expect(formatWorkOrderCount(1)).toBe("1 orden");
    expect(formatWorkOrderCount(2)).toBe("2 órdenes");
    expect(formatWorkOrderCount(1234)).toBe("1234 órdenes");
  });

  it("rechaza números negativos, decimales o no finitos", () => {
    expect(() => formatWorkOrderCount(-1)).toThrow(RangeError);
    expect(() => formatWorkOrderCount(1.5)).toThrow(RangeError);
    expect(() => formatWorkOrderCount(Number.NaN)).toThrow(RangeError);
    expect(() => formatWorkOrderCount(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
