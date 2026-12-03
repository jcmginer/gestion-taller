import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  CUSTOMER_SEARCH_MAX_LENGTH,
  customerIdSchema,
  customerSchema,
  isValidSpanishTaxId,
  normalizeSpanishPhone,
  normalizeTaxId,
  parseCustomerSearch,
  readCustomerFormValues,
  readSearchQuery,
  searchQuerySchema,
} from "./customers";

const VALID_INPUT = {
  name: "Ana García",
  phone: "612 345 678",
  email: "",
  taxId: "",
  notes: "",
};

function fieldErrors(input: unknown) {
  const result = customerSchema.safeParse(input);
  if (result.success) {
    return {};
  }
  return z.flattenError(result.error).fieldErrors;
}

describe("normalizeSpanishPhone", () => {
  it("acepta móviles y fijos de 9 dígitos que empiezan por 6, 7, 8 o 9", () => {
    expect(normalizeSpanishPhone("612345678")).toBe("612345678");
    expect(normalizeSpanishPhone("712345678")).toBe("712345678");
    expect(normalizeSpanishPhone("812345678")).toBe("812345678");
    expect(normalizeSpanishPhone("912345678")).toBe("912345678");
  });

  it("quita espacios, guiones y puntos", () => {
    expect(normalizeSpanishPhone("612 34 56 78")).toBe("612345678");
    expect(normalizeSpanishPhone("612-345-678")).toBe("612345678");
    expect(normalizeSpanishPhone("612.345.678")).toBe("612345678");
    expect(normalizeSpanishPhone(" 612\t345 678 ")).toBe("612345678");
  });

  it("quita el prefijo +34", () => {
    expect(normalizeSpanishPhone("+34612345678")).toBe("612345678");
    expect(normalizeSpanishPhone("+34 612 345 678")).toBe("612345678");
    expect(normalizeSpanishPhone("+34-912-34-56-78")).toBe("912345678");
  });

  it("rechaza números que empiezan por 0 a 5", () => {
    for (const first of ["0", "1", "2", "3", "4", "5"]) {
      expect(normalizeSpanishPhone(`${first}12345678`)).toBeNull();
    }
  });

  it("rechaza longitudes incorrectas", () => {
    expect(normalizeSpanishPhone("61234567")).toBeNull();
    expect(normalizeSpanishPhone("6123456789")).toBeNull();
    expect(normalizeSpanishPhone("+3461234567")).toBeNull();
  });

  it("rechaza vacío, letras, otros prefijos y el prefijo sin +", () => {
    expect(normalizeSpanishPhone("")).toBeNull();
    expect(normalizeSpanishPhone("   ")).toBeNull();
    expect(normalizeSpanishPhone("61234567a")).toBeNull();
    expect(normalizeSpanishPhone("+33612345678")).toBeNull();
    expect(normalizeSpanishPhone("34612345678")).toBeNull();
    expect(normalizeSpanishPhone("+34")).toBeNull();
    expect(normalizeSpanishPhone("(612) 345 678")).toBeNull();
  });
});

describe("normalizeTaxId", () => {
  it("pasa a mayúsculas y quita espacios, guiones y puntos", () => {
    expect(normalizeTaxId("12.345.678-z")).toBe("12345678Z");
    expect(normalizeTaxId(" x 1234567 l ")).toBe("X1234567L");
    expect(normalizeTaxId("")).toBe("");
  });
});

describe("isValidSpanishTaxId", () => {
  it("acepta DNI con la letra correcta", () => {
    expect(isValidSpanishTaxId("12345678Z")).toBe(true);
    expect(isValidSpanishTaxId("00000000T")).toBe(true);
  });

  it("rechaza DNI con la letra incorrecta", () => {
    expect(isValidSpanishTaxId("12345678A")).toBe(false);
    expect(isValidSpanishTaxId("00000000R")).toBe(false);
  });

  it("acepta NIE X, Y y Z con la letra correcta", () => {
    expect(isValidSpanishTaxId("X1234567L")).toBe(true);
    expect(isValidSpanishTaxId("Y1234567X")).toBe(true);
    expect(isValidSpanishTaxId("Z1234567R")).toBe(true);
  });

  it("rechaza NIE con la letra incorrecta", () => {
    expect(isValidSpanishTaxId("X1234567A")).toBe(false);
  });

  it("acepta CIF con dígito de control (sociedades A, B, E, H)", () => {
    expect(isValidSpanishTaxId("B12345674")).toBe(true);
    expect(isValidSpanishTaxId("A58818501")).toBe(true);
  });

  it("rechaza CIF de sociedad con letra de control o dígito incorrecto", () => {
    expect(isValidSpanishTaxId("B1234567D")).toBe(false);
    expect(isValidSpanishTaxId("B12345675")).toBe(false);
  });

  it("acepta CIF con letra de control (entidades N, P, Q, R, S, W)", () => {
    expect(isValidSpanishTaxId("Q2826000H")).toBe(true);
    expect(isValidSpanishTaxId("P2800000H")).toBe(true);
    expect(isValidSpanishTaxId("N0032484H")).toBe(true);
  });

  it("rechaza CIF de entidad pública con dígito en lugar de letra", () => {
    expect(isValidSpanishTaxId("P28000008")).toBe(false);
    expect(isValidSpanishTaxId("P2800000E")).toBe(false);
  });

  it("acepta dígito o letra en el resto de entidades (p. ej. J)", () => {
    expect(isValidSpanishTaxId("J12345674")).toBe(true);
    expect(isValidSpanishTaxId("J1234567D")).toBe(true);
    expect(isValidSpanishTaxId("J1234567E")).toBe(false);
  });

  it("rechaza vacío, longitudes incorrectas, minúsculas y formatos desconocidos", () => {
    expect(isValidSpanishTaxId("")).toBe(false);
    expect(isValidSpanishTaxId("1234567Z")).toBe(false);
    expect(isValidSpanishTaxId("123456789Z")).toBe(false);
    expect(isValidSpanishTaxId("12345678z")).toBe(false);
    expect(isValidSpanishTaxId("I1234567A")).toBe(false);
    expect(isValidSpanishTaxId("K1234567A")).toBe(false);
    expect(isValidSpanishTaxId("123456789")).toBe(false);
  });
});

describe("customerSchema", () => {
  it("acepta un cliente con solo nombre y teléfono y normaliza los vacíos a null", () => {
    const result = customerSchema.safeParse(VALID_INPUT);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      name: "Ana García",
      phone: "612345678",
      email: null,
      taxId: null,
      notes: null,
    });
  });

  it("acepta y normaliza todos los campos", () => {
    const result = customerSchema.safeParse({
      name: "  Talleres López SL ",
      phone: "+34 912-345-678",
      email: " ana@example.com ",
      taxId: "b-1234567-4",
      notes: "  Prefiere WhatsApp  ",
    });
    expect(result.data).toEqual({
      name: "Talleres López SL",
      phone: "912345678",
      email: "ana@example.com",
      taxId: "B12345674",
      notes: "Prefiere WhatsApp",
    });
  });

  it("exige el nombre", () => {
    expect(fieldErrors({ ...VALID_INPUT, name: "" }).name).toEqual([
      "Escribe el nombre del cliente.",
    ]);
    expect(fieldErrors({ ...VALID_INPUT, name: "   " }).name).toEqual([
      "Escribe el nombre del cliente.",
    ]);
  });

  it("limita el nombre a 120 caracteres", () => {
    expect(fieldErrors({ ...VALID_INPUT, name: "a".repeat(120) }).name).toBeUndefined();
    expect(fieldErrors({ ...VALID_INPUT, name: "a".repeat(121) }).name).toEqual([
      "El nombre no puede tener más de 120 caracteres.",
    ]);
  });

  it("exige el teléfono", () => {
    expect(fieldErrors({ ...VALID_INPUT, phone: "" }).phone).toEqual([
      "Escribe el teléfono del cliente.",
    ]);
  });

  it("rechaza un teléfono no válido", () => {
    expect(fieldErrors({ ...VALID_INPUT, phone: "512345678" }).phone).toEqual([
      "Escribe un teléfono español de 9 dígitos que empiece por 6, 7, 8 o 9.",
    ]);
  });

  it("rechaza un email con formato no válido o demasiado largo", () => {
    expect(fieldErrors({ ...VALID_INPUT, email: "ana@" }).email).toEqual([
      "Escribe un email válido.",
    ]);
    const long = `${"a".repeat(250)}@example.com`;
    expect(fieldErrors({ ...VALID_INPUT, email: long }).email).toContain(
      "El email es demasiado largo.",
    );
  });

  it("rechaza un NIF con la letra incorrecta", () => {
    expect(fieldErrors({ ...VALID_INPUT, taxId: "12345678A" }).taxId).toEqual([
      "Escribe un NIF, NIE o CIF válido (revisa la letra o el dígito final).",
    ]);
  });

  it("limita las notas a 2000 caracteres", () => {
    expect(fieldErrors({ ...VALID_INPUT, notes: "a".repeat(2000) }).notes).toBeUndefined();
    expect(fieldErrors({ ...VALID_INPUT, notes: "a".repeat(2001) }).notes).toEqual([
      "Las notas no pueden tener más de 2000 caracteres.",
    ]);
  });

  it("rechaza campos ausentes o que no son texto", () => {
    const errors = fieldErrors({ name: 42, phone: null });
    expect(errors.name).toEqual(["Escribe el nombre del cliente."]);
    expect(errors.phone).toEqual(["Escribe el teléfono del cliente."]);
    expect(errors.email).toEqual(["El valor no es válido."]);
  });
});

describe("customerIdSchema", () => {
  it("acepta un UUID", () => {
    expect(customerIdSchema.safeParse("3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b").success).toBe(true);
  });

  it("rechaza vacío y textos que no son UUID", () => {
    expect(customerIdSchema.safeParse("").success).toBe(false);
    expect(customerIdSchema.safeParse("123").success).toBe(false);
    expect(customerIdSchema.safeParse("nuevo").success).toBe(false);
    expect(customerIdSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("readCustomerFormValues", () => {
  it("lee los campos como texto y deja vacío lo que falta o no es texto", () => {
    const formData = new FormData();
    formData.set("name", "Ana");
    formData.set("phone", "612 345 678");
    formData.set("email", new Blob(["x"]));
    formData.set("other", "ignorado");
    expect(readCustomerFormValues(formData)).toEqual({
      name: "Ana",
      phone: "612 345 678",
      email: "",
      taxId: "",
      notes: "",
    });
  });

  it("recorta los textos enormes", () => {
    const formData = new FormData();
    formData.set("notes", "a".repeat(10_000));
    expect(readCustomerFormValues(formData).notes).toHaveLength(2001);
  });
});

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
    const longest = "a".repeat(CUSTOMER_SEARCH_MAX_LENGTH);
    expect(readSearchQuery(longest)).toBe(longest);
    expect(readSearchQuery(`  ${longest}  `)).toBe(longest);
    expect(readSearchQuery(`${longest}a`)).toBe("");
    expect(readSearchQuery("a".repeat(500))).toBe("");
  });
});

describe("parseCustomerSearch", () => {
  it("sin texto no filtra", () => {
    expect(parseCustomerSearch("")).toBeNull();
    expect(parseCustomerSearch("   ")).toBeNull();
  });

  it("un nombre busca solo por nombre", () => {
    expect(parseCustomerSearch(" García ")).toEqual({ nameTerm: "García", phoneDigits: null });
  });

  it("un teléfono parcial con espacios, guiones o puntos busca por sus dígitos", () => {
    expect(parseCustomerSearch("612 34")).toEqual({ nameTerm: "612 34", phoneDigits: "61234" });
    expect(parseCustomerSearch("612-345.6")).toEqual({
      nameTerm: "612-345.6",
      phoneDigits: "6123456",
    });
    expect(parseCustomerSearch("0")).toEqual({ nameTerm: "0", phoneDigits: "0" });
  });

  it("quita el prefijo +34 del teléfono", () => {
    expect(parseCustomerSearch("+34 612")).toEqual({ nameTerm: "+34 612", phoneDigits: "612" });
  });

  it("si mezcla letras y números no busca por teléfono", () => {
    expect(parseCustomerSearch("Ana 612")).toEqual({ nameTerm: "Ana 612", phoneDigits: null });
    expect(parseCustomerSearch("+34")).toEqual({ nameTerm: "+34", phoneDigits: null });
    expect(parseCustomerSearch("-")).toEqual({ nameTerm: "-", phoneDigits: null });
  });

  it("limita la longitud del texto", () => {
    expect(parseCustomerSearch("a".repeat(500))?.nameTerm).toHaveLength(CUSTOMER_SEARCH_MAX_LENGTH);
  });
});
