import { describe, expect, it } from "vitest";
import { formatEuros, formatPhone } from "./format";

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
