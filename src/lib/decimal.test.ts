import { describe, expect, it } from "vitest";
import { hundredthsToInput, parseHundredths } from "./decimal";

const MAX = 999_999;

describe("parseHundredths", () => {
  it("convierte números con coma o punto decimal a centésimas enteras", () => {
    expect(parseHundredths("0,5", { max: MAX })).toEqual({ ok: true, value: 50 });
    expect(parseHundredths("0.5", { max: MAX })).toEqual({ ok: true, value: 50 });
    expect(parseHundredths("4,5", { max: MAX })).toEqual({ ok: true, value: 450 });
    expect(parseHundredths("1,25", { max: MAX })).toEqual({ ok: true, value: 125 });
    expect(parseHundredths("1.25", { max: MAX })).toEqual({ ok: true, value: 125 });
    expect(parseHundredths("12", { max: MAX })).toEqual({ ok: true, value: 1200 });
    expect(parseHundredths("0,07", { max: MAX })).toEqual({ ok: true, value: 7 });
    expect(parseHundredths("007,10", { max: MAX })).toEqual({ ok: true, value: 710 });
  });

  it("es exacto donde la coma flotante falla", () => {
    // 1.1 * 100 = 110.00000000000001 y 0.29 * 100 = 28.999999999999996 en coma flotante.
    expect(parseHundredths("1,1", { max: MAX })).toEqual({ ok: true, value: 110 });
    expect(parseHundredths("0,29", { max: MAX })).toEqual({ ok: true, value: 29 });
    expect(parseHundredths("4,35", { max: MAX })).toEqual({ ok: true, value: 435 });
  });

  it("recorta los espacios de los extremos", () => {
    expect(parseHundredths("  2,5  ", { max: MAX })).toEqual({ ok: true, value: 250 });
  });

  it("acepta el cero (quien llama decide si vale)", () => {
    expect(parseHundredths("0", { max: MAX })).toEqual({ ok: true, value: 0 });
    expect(parseHundredths("0,00", { max: MAX })).toEqual({ ok: true, value: 0 });
  });

  it("distingue vacío, negativos, más de 2 decimales y formatos no válidos", () => {
    expect(parseHundredths("", { max: MAX })).toEqual({ ok: false, error: "empty" });
    expect(parseHundredths("   ", { max: MAX })).toEqual({ ok: false, error: "empty" });
    expect(parseHundredths("-1", { max: MAX })).toEqual({ ok: false, error: "negative" });
    expect(parseHundredths("−0,5", { max: MAX })).toEqual({ ok: false, error: "negative" });
    expect(parseHundredths("1,255", { max: MAX })).toEqual({
      ok: false,
      error: "too_many_decimals",
    });
    expect(parseHundredths("0.001", { max: MAX })).toEqual({
      ok: false,
      error: "too_many_decimals",
    });
    for (const raw of [
      "abc",
      "1,2,3",
      "1.2.3",
      ",5",
      "5,",
      "1e3",
      "+1",
      "1 h",
      "0x10",
      "Infinity",
      "NaN",
    ]) {
      expect(parseHundredths(raw, { max: MAX }), raw).toEqual({ ok: false, error: "format" });
    }
  });

  it("respeta el máximo", () => {
    expect(parseHundredths("9999,99", { max: MAX })).toEqual({ ok: true, value: MAX });
    expect(parseHundredths("10000", { max: MAX })).toEqual({ ok: false, error: "too_large" });
    expect(parseHundredths("9".repeat(30), { max: MAX })).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("sin separador de miles, el punto seguido de 3 cifras son decimales de más", () => {
    expect(parseHundredths("1.234", { max: MAX })).toEqual({
      ok: false,
      error: "too_many_decimals",
    });
    expect(parseHundredths("1 234", { max: MAX })).toEqual({ ok: false, error: "format" });
  });

  it("con separador de miles, admite puntos o espacios en grupos de tres y coma decimal", () => {
    const options = { max: 99_999_999, allowThousands: true };
    expect(parseHundredths("1.234", options)).toEqual({ ok: true, value: 123400 });
    expect(parseHundredths("1.234,56", options)).toEqual({ ok: true, value: 123456 });
    expect(parseHundredths("12 345,6", options)).toEqual({ ok: true, value: 1234560 });
    expect(parseHundredths("999.999,99", options)).toEqual({ ok: true, value: 99_999_999 });
    expect(parseHundredths("12.5", options)).toEqual({ ok: true, value: 1250 });
    expect(parseHundredths("12.50", options)).toEqual({ ok: true, value: 1250 });
    expect(parseHundredths("1.234.567", options)).toEqual({ ok: false, error: "too_large" });
    expect(parseHundredths("1.234,567", options)).toEqual({
      ok: false,
      error: "too_many_decimals",
    });
    // Grupos mal formados o separadores mezclados.
    expect(parseHundredths("1.23.456", options)).toEqual({ ok: false, error: "format" });
    expect(parseHundredths("1.234 567", options)).toEqual({ ok: false, error: "format" });
    expect(parseHundredths("1.234.56", options)).toEqual({ ok: false, error: "format" });
  });
});

describe("hundredthsToInput", () => {
  it("escribe solo los decimales necesarios, con coma", () => {
    expect(hundredthsToInput(50)).toBe("0,5");
    expect(hundredthsToInput(125)).toBe("1,25");
    expect(hundredthsToInput(400)).toBe("4");
    expect(hundredthsToInput(0)).toBe("0");
    expect(hundredthsToInput(123456)).toBe("1234,56");
  });

  it("con fixedDecimals siempre escribe 2 decimales", () => {
    expect(hundredthsToInput(4500, { fixedDecimals: true })).toBe("45,00");
    expect(hundredthsToInput(1250, { fixedDecimals: true })).toBe("12,50");
    expect(hundredthsToInput(7, { fixedDecimals: true })).toBe("0,07");
    expect(hundredthsToInput(0, { fixedDecimals: true })).toBe("0,00");
  });

  it("lo que escribe se vuelve a leer igual", () => {
    for (const value of [0, 1, 7, 50, 99, 100, 125, 450, 999_999]) {
      expect(parseHundredths(hundredthsToInput(value), { max: MAX })).toEqual({ ok: true, value });
    }
  });

  it("rechaza valores que no son centésimas enteras no negativas", () => {
    expect(() => hundredthsToInput(1.5)).toThrow(RangeError);
    expect(() => hundredthsToInput(-1)).toThrow(RangeError);
    expect(() => hundredthsToInput(Number.NaN)).toThrow(RangeError);
  });
});
