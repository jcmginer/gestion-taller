import { describe, expect, it } from "vitest";
import { readSearchQuery, SEARCH_QUERY_MAX_LENGTH, searchQuerySchema } from "./search";

describe("readSearchQuery", () => {
  it("devuelve el texto recortado", () => {
    expect(readSearchQuery("  ana ")).toBe("ana");
  });

  it("usa el primer valor si el parámetro se repite", () => {
    expect(readSearchQuery(["ana", "luis"])).toBe("ana");
  });

  it("devuelve vacío si no hay búsqueda", () => {
    expect(readSearchQuery(undefined)).toBe("");
    expect(readSearchQuery([])).toBe("");
    expect(readSearchQuery("   ")).toBe("");
    expect(readSearchQuery([""])).toBe("");
  });

  it("usa el primero aunque sea el único válido o esté vacío", () => {
    expect(readSearchQuery(["", "ana"])).toBe("");
    expect(readSearchQuery(["  612 34 ", "x"])).toBe("612 34");
  });

  it("descarta valores que no son texto", () => {
    expect(searchQuerySchema.parse(42)).toBe("");
    expect(searchQuerySchema.parse(null)).toBe("");
    expect(searchQuerySchema.parse({ q: "ana" })).toBe("");
    expect(searchQuerySchema.parse([42, "ana"])).toBe("");
  });

  it("descarta una búsqueda de más de 100 caracteres", () => {
    expect(SEARCH_QUERY_MAX_LENGTH).toBe(100);
    const longest = "a".repeat(SEARCH_QUERY_MAX_LENGTH);
    expect(readSearchQuery(longest)).toBe(longest);
    expect(readSearchQuery(`  ${longest}  `)).toBe(longest);
    expect(readSearchQuery(`${longest}a`)).toBe("");
    expect(readSearchQuery("a".repeat(500))).toBe("");
  });
});
