import { describe, expect, it } from "vitest";
import {
  daysSince,
  formatDate,
  formatDateTime,
  formatEuros,
  formatHundredths,
  formatKilometres,
  formatDaysAgo,
  formatPhone,
  phoneHref,
} from "./format";

// Intl usa espacio duro (U+00A0) entre importe y símbolo.
const normalize = (s: string) => s.replace(/ /g, " ");

describe("formatEuros", () => {
  it("formatea céntimos como euros con formato español", () => {
    expect(normalize(formatEuros(123456))).toBe("1.234,56 €");
  });

  it("formatea cero", () => {
    expect(normalize(formatEuros(0))).toBe("0,00 €");
  });

  it("rechaza importes que no son céntimos enteros", () => {
    expect(() => formatEuros(10.5)).toThrow(TypeError);
  });
});

describe("formatPhone", () => {
  it("agrupa los 9 dígitos de tres en tres", () => {
    expect(formatPhone("612345678")).toBe("612 345 678");
  });

  it("deja tal cual lo que no son 9 dígitos", () => {
    expect(formatPhone("")).toBe("");
    expect(formatPhone("61234567")).toBe("61234567");
    expect(formatPhone("6123456789")).toBe("6123456789");
    expect(formatPhone("61234567a")).toBe("61234567a");
  });
});

describe("formatKilometres", () => {
  it("agrupa los miles con punto", () => {
    expect(formatKilometres(123456)).toBe("123.456 km");
    expect(formatKilometres(1234)).toBe("1.234 km");
    expect(formatKilometres(9999999)).toBe("9.999.999 km");
  });

  it("formatea cero y números pequeños", () => {
    expect(formatKilometres(0)).toBe("0 km");
    expect(formatKilometres(999)).toBe("999 km");
  });

  it("rechaza kilometrajes que no son enteros", () => {
    expect(() => formatKilometres(10.5)).toThrow(TypeError);
    expect(() => formatKilometres(Number.NaN)).toThrow(TypeError);
  });
});

describe("formatHundredths", () => {
  it("muestra horas y cantidades con los decimales necesarios", () => {
    expect(formatHundredths(50)).toBe("0,5");
    expect(formatHundredths(125)).toBe("1,25");
    expect(formatHundredths(400)).toBe("4");
    expect(formatHundredths(1)).toBe("0,01");
  });

  it("formatea cero y agrupa los miles", () => {
    expect(formatHundredths(0)).toBe("0");
    expect(formatHundredths(123456)).toBe("1.234,56");
  });

  it("rechaza valores que no son centésimas enteras", () => {
    expect(() => formatHundredths(1.5)).toThrow(TypeError);
    expect(() => formatHundredths(Number.NaN)).toThrow(TypeError);
  });
});

describe("formatDate", () => {
  it("muestra la fecha en la hora de España", () => {
    expect(formatDate("2026-12-03T10:00:00Z")).toBe("3 de diciembre de 2026");
    // 23:30 UTC del 31 de diciembre ya es 1 de enero en España.
    expect(formatDate("2026-12-31T23:30:00Z")).toBe("1 de enero de 2027");
  });

  it("rechaza fechas no válidas", () => {
    expect(() => formatDate("no es una fecha")).toThrow(RangeError);
  });
});

describe("formatDateTime", () => {
  it("muestra la fecha y la hora en la hora de España (invierno, UTC+1)", () => {
    expect(formatDateTime("2026-12-03T09:05:00Z")).toBe("3 de diciembre de 2026 a las 10:05");
  });

  it("tiene en cuenta el horario de verano (UTC+2) y el cambio de día", () => {
    expect(formatDateTime("2026-07-01T22:30:00Z")).toBe("2 de julio de 2026 a las 00:30");
    expect(formatDateTime("2026-12-31T23:00:00Z")).toBe("1 de enero de 2027 a las 00:00");
  });

  it("acepta las fechas con zona horaria que devuelve la base de datos", () => {
    expect(formatDateTime("2026-12-04T08:15:42.123456+00:00")).toBe(
      "4 de diciembre de 2026 a las 09:15",
    );
  });

  it("rechaza fechas no válidas", () => {
    expect(() => formatDateTime("")).toThrow(RangeError);
    expect(() => formatDateTime("no es una fecha")).toThrow(RangeError);
  });
});

describe("phoneHref", () => {
  it("añade el prefijo +34 a un teléfono español normalizado", () => {
    expect(phoneHref("612345678")).toBe("tel:+34612345678");
    expect(phoneHref("912345678")).toBe("tel:+34912345678");
  });

  it("con otro formato deja solo los dígitos y el «+»", () => {
    expect(phoneHref("+44 20 7946 0958")).toBe("tel:+442079460958");
    expect(phoneHref("12345")).toBe("tel:12345");
    expect(phoneHref("")).toBe("tel:");
  });
});

describe("daysSince", () => {
  const now = new Date("2026-12-04T10:00:00Z");

  it("cuenta días naturales en la hora de España", () => {
    expect(daysSince("2026-12-04T08:00:00Z", now)).toBe(0);
    expect(daysSince("2026-12-03T22:59:00Z", now)).toBe(1);
    // 23:30 UTC del día 3 ya es día 4 en España.
    expect(daysSince("2026-12-03T23:30:00Z", now)).toBe(0);
    expect(daysSince("2026-11-24T10:00:00Z", now)).toBe(10);
    expect(daysSince("2025-12-04T10:00:00Z", now)).toBe(365);
  });

  it("no le afecta el cambio de hora", () => {
    // Del 24 de octubre (verano) al 26 de octubre (invierno) de 2026.
    expect(daysSince("2026-10-24T22:30:00Z", new Date("2026-10-26T23:30:00Z"))).toBe(2);
    expect(daysSince("2026-03-28T12:00:00Z", new Date("2026-03-30T12:00:00Z"))).toBe(2);
  });

  it("una fecha futura cuenta como hoy", () => {
    expect(daysSince("2026-12-10T10:00:00Z", now)).toBe(0);
  });

  it("rechaza fechas no válidas", () => {
    expect(() => daysSince("no es una fecha", now)).toThrow(RangeError);
    expect(() => daysSince("", now)).toThrow(RangeError);
    expect(() => daysSince("2026-12-04T08:00:00Z", new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe("formatDaysAgo", () => {
  const now = new Date("2026-12-04T10:00:00Z");

  it("dice «hoy», «ayer» o «hace N días»", () => {
    expect(formatDaysAgo("2026-12-04T00:30:00Z", now)).toBe("hoy");
    expect(formatDaysAgo("2026-12-03T12:00:00Z", now)).toBe("ayer");
    expect(formatDaysAgo("2026-12-02T12:00:00Z", now)).toBe("hace 2 días");
    expect(formatDaysAgo("2026-11-04T12:00:00Z", now)).toBe("hace 30 días");
  });
});
