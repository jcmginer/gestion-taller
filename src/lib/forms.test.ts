import { describe, expect, it } from "vitest";
import { optionalText, readFormText, stripSeparators } from "./forms";

describe("stripSeparators", () => {
  it("quita espacios, tabuladores, guiones y puntos", () => {
    expect(stripSeparators(" 12-34.5 6\t7 ")).toBe("1234567");
    expect(stripSeparators("1234 BCD")).toBe("1234BCD");
  });

  it("deja igual lo que no tiene separadores y vacío si solo hay separadores", () => {
    expect(stripSeparators("ABC123")).toBe("ABC123");
    expect(stripSeparators("")).toBe("");
    expect(stripSeparators(" - . ")).toBe("");
  });

  it("no quita otros signos", () => {
    expect(stripSeparators("a/b_c%")).toBe("a/b_c%");
  });
});

describe("optionalText", () => {
  it("recorta y devuelve el texto", () => {
    expect(optionalText().parse("  hola ")).toBe("hola");
  });

  it("devuelve null si queda vacío", () => {
    expect(optionalText().parse("")).toBeNull();
    expect(optionalText().parse("   ")).toBeNull();
  });

  it("rechaza lo que no es texto", () => {
    const result = optionalText().safeParse(42);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("El valor no es válido.");
    expect(optionalText().safeParse(undefined).success).toBe(false);
  });
});

describe("readFormText", () => {
  it("lee el texto tal cual", () => {
    const formData = new FormData();
    formData.set("plate", " 1234 bcd ");
    expect(readFormText(formData, "plate", 50)).toBe(" 1234 bcd ");
  });

  it("devuelve vacío si falta o no es texto", () => {
    const formData = new FormData();
    formData.set("file", new Blob(["x"]));
    expect(readFormText(formData, "missing", 50)).toBe("");
    expect(readFormText(formData, "file", 50)).toBe("");
  });

  it("recorta a la longitud indicada", () => {
    const formData = new FormData();
    formData.set("notes", "a".repeat(100));
    expect(readFormText(formData, "notes", 10)).toBe("a".repeat(10));
    expect(readFormText(formData, "notes", 0)).toBe("");
  });
});
