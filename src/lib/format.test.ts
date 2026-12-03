import { describe, expect, it } from "vitest";
import { formatEuros } from "./format";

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
