import { describe, expect, it } from "vitest";
import {
  centsToInput,
  MAX_PRICE_CENTS,
  optionalPriceCentsSchema,
  parseEurosToCents,
  priceCentsSchema,
} from "./money";

describe("parseEurosToCents", () => {
  it("convierte euros escritos con coma o punto a céntimos", () => {
    expect(parseEurosToCents("12,50")).toEqual({ ok: true, value: 1250 });
    expect(parseEurosToCents("12.50")).toEqual({ ok: true, value: 1250 });
    expect(parseEurosToCents("12,5")).toEqual({ ok: true, value: 1250 });
    expect(parseEurosToCents("45")).toEqual({ ok: true, value: 4500 });
    expect(parseEurosToCents("0,01")).toEqual({ ok: true, value: 1 });
    expect(parseEurosToCents("0")).toEqual({ ok: true, value: 0 });
  });

  it("admite separador de miles y el símbolo € al final", () => {
    expect(parseEurosToCents("1.234,56")).toEqual({ ok: true, value: 123456 });
    expect(parseEurosToCents("1.200")).toEqual({ ok: true, value: 120000 });
    expect(parseEurosToCents("12,50 €")).toEqual({ ok: true, value: 1250 });
    expect(parseEurosToCents("12,50€")).toEqual({ ok: true, value: 1250 });
  });

  it("es exacto donde la coma flotante falla", () => {
    // 19.99 * 100 = 1998.9999999999998 en coma flotante.
    expect(parseEurosToCents("19,99")).toEqual({ ok: true, value: 1999 });
    expect(parseEurosToCents("0,29")).toEqual({ ok: true, value: 29 });
  });

  it("rechaza vacío, negativos, más de 2 decimales, texto y lo que pasa del máximo", () => {
    expect(parseEurosToCents("")).toEqual({ ok: false, error: "empty" });
    expect(parseEurosToCents("-5")).toEqual({ ok: false, error: "negative" });
    expect(parseEurosToCents("12,505")).toEqual({ ok: false, error: "too_many_decimals" });
    expect(parseEurosToCents("doce")).toEqual({ ok: false, error: "format" });
    expect(parseEurosToCents("€")).toEqual({ ok: false, error: "empty" });
    expect(parseEurosToCents("999.999,99")).toEqual({ ok: true, value: MAX_PRICE_CENTS });
    expect(parseEurosToCents("1.000.000")).toEqual({ ok: false, error: "too_large" });
  });
});

describe("centsToInput", () => {
  it("escribe los céntimos como euros con 2 decimales y coma", () => {
    expect(centsToInput(4500)).toBe("45,00");
    expect(centsToInput(1)).toBe("0,01");
    expect(centsToInput(0)).toBe("0,00");
    expect(centsToInput(MAX_PRICE_CENTS)).toBe("999999,99");
  });

  it("lo que escribe se vuelve a leer igual", () => {
    for (const cents of [0, 1, 99, 1250, 4500, MAX_PRICE_CENTS]) {
      expect(parseEurosToCents(centsToInput(cents))).toEqual({ ok: true, value: cents });
    }
  });
});

describe("priceCentsSchema", () => {
  it("devuelve céntimos si el precio es válido", () => {
    expect(priceCentsSchema().parse("12,50")).toBe(1250);
  });

  it("explica cada error en español", () => {
    const message = (raw: string) => priceCentsSchema().safeParse(raw).error?.issues[0]?.message;
    expect(message("")).toBe("Escribe el precio.");
    expect(message("abc")).toBe("Escribe el precio en euros, por ejemplo 12,50.");
    expect(message("-1")).toBe("El precio no puede ser negativo.");
    expect(message("1,234")).toBe("El precio admite como mucho 2 decimales.");
    expect(message("1000000")?.replace(/\u00a0/g, " ")).toBe(
      "El precio no puede pasar de 999.999,99 €.",
    );
    expect(message("1".repeat(21))).toBe("Escribe el precio en euros, por ejemplo 12,50.");
  });

  it("rechaza lo que no es texto", () => {
    expect(priceCentsSchema().safeParse(12).success).toBe(false);
  });
});

describe("optionalPriceCentsSchema", () => {
  it("vacío es null", () => {
    expect(optionalPriceCentsSchema().parse("")).toBeNull();
    expect(optionalPriceCentsSchema().parse("   ")).toBeNull();
  });

  it("con valor, lo valida como un precio", () => {
    expect(optionalPriceCentsSchema().parse("45")).toBe(4500);
    expect(optionalPriceCentsSchema().safeParse("4,555").success).toBe(false);
    expect(optionalPriceCentsSchema().safeParse("-1").success).toBe(false);
  });
});
