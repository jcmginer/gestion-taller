import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { SEARCH_QUERY_MAX_LENGTH } from "./search";
import {
  EMPTY_VEHICLE_FORM_VALUES,
  isValidPlate,
  isValidVin,
  MAX_MILEAGE_KM,
  maxVehicleYear,
  normalizePlate,
  normalizeVin,
  parseMileage,
  parsePlateSearch,
  readVehicleFormValues,
  VEHICLE_MAKE_MAX_LENGTH,
  VEHICLE_MODEL_MAX_LENGTH,
  vehicleIdSchema,
  vehicleSchema,
} from "./vehicles";

const VALID_INPUT = {
  plate: "1234 bcd",
  make: "Seat",
  model: "Ibiza",
  year: "",
  vin: "",
  mileage: "",
};

function fieldErrors(input: unknown) {
  const result = vehicleSchema.safeParse(input);
  if (result.success) {
    return {};
  }
  return z.flattenError(result.error).fieldErrors;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("normalizePlate", () => {
  it("pasa a mayúsculas y quita espacios, guiones y puntos", () => {
    expect(normalizePlate("1234 bcd")).toBe("1234BCD");
    expect(normalizePlate("1234-BCD")).toBe("1234BCD");
    expect(normalizePlate(" m-1234-ab ")).toBe("M1234AB");
    expect(normalizePlate("ab.12.cd")).toBe("AB12CD");
    expect(normalizePlate("1234\tbcd")).toBe("1234BCD");
  });

  it("deja vacío si solo hay separadores", () => {
    expect(normalizePlate("")).toBe("");
    expect(normalizePlate(" - ")).toBe("");
  });

  it("no quita otros signos (los rechaza isValidPlate)", () => {
    expect(normalizePlate("12/34")).toBe("12/34");
  });
});

describe("isValidPlate", () => {
  it("acepta matrículas actuales, antiguas, históricas y extranjeras", () => {
    expect(isValidPlate("1234BCD")).toBe(true);
    expect(isValidPlate("M1234AB")).toBe(true);
    expect(isValidPlate("H1234BBB")).toBe(true);
    expect(isValidPlate("B123456")).toBe(true);
    expect(isValidPlate("AB123CD")).toBe(true);
  });

  it("acepta de 2 a 12 caracteres", () => {
    expect(isValidPlate("A1")).toBe(true);
    expect(isValidPlate("A".repeat(12))).toBe(true);
    expect(isValidPlate("A")).toBe(false);
    expect(isValidPlate("A".repeat(13))).toBe(false);
    expect(isValidPlate("")).toBe(false);
  });

  it("rechaza minúsculas, separadores y otros signos", () => {
    expect(isValidPlate("1234bcd")).toBe(false);
    expect(isValidPlate("1234 BCD")).toBe(false);
    expect(isValidPlate("1234-BCD")).toBe(false);
    expect(isValidPlate("1234%BCD")).toBe(false);
    expect(isValidPlate("1234ÑBC")).toBe(false);
  });
});

describe("normalizeVin e isValidVin", () => {
  it("normaliza a mayúsculas sin separadores", () => {
    expect(normalizeVin("vss zzz 6j z9r 012345")).toBe("VSSZZZ6JZ9R012345");
  });

  it("acepta 17 letras o dígitos sin I, O ni Q", () => {
    expect(isValidVin("VSSZZZ6JZ9R012345")).toBe(true);
    expect(isValidVin("1HGCM82633A004352")).toBe(true);
  });

  it("rechaza longitudes distintas de 17", () => {
    expect(isValidVin("VSSZZZ6JZ9R01234")).toBe(false);
    expect(isValidVin("VSSZZZ6JZ9R0123456")).toBe(false);
    expect(isValidVin("")).toBe(false);
  });

  it("rechaza I, O, Q, minúsculas y signos", () => {
    expect(isValidVin("VSSZZZ6JZ9R01234I")).toBe(false);
    expect(isValidVin("VSSZZZ6JZ9R01234O")).toBe(false);
    expect(isValidVin("VSSZZZ6JZ9R01234Q")).toBe(false);
    expect(isValidVin("vsszzz6jz9r012345")).toBe(false);
    expect(isValidVin("VSSZZZ6JZ9R01234-")).toBe(false);
  });
});

describe("maxVehicleYear", () => {
  it("es el año actual (UTC) más uno", () => {
    expect(maxVehicleYear(new Date("2026-06-15T12:00:00Z"))).toBe(2027);
    expect(maxVehicleYear(new Date("2026-12-31T23:59:59Z"))).toBe(2027);
    expect(maxVehicleYear(new Date("2027-01-01T00:00:00Z"))).toBe(2028);
  });
});

describe("parseMileage", () => {
  it("acepta enteros, con o sin separador de miles", () => {
    expect(parseMileage("0")).toBe(0);
    expect(parseMileage("123456")).toBe(123456);
    expect(parseMileage("123.456")).toBe(123456);
    expect(parseMileage("123 456")).toBe(123456);
    expect(parseMileage(" 1.234.567 ")).toBe(1234567);
  });

  it("acepta hasta 9.999.999", () => {
    expect(parseMileage(String(MAX_MILEAGE_KM))).toBe(MAX_MILEAGE_KM);
    expect(parseMileage(String(MAX_MILEAGE_KM + 1))).toBeNull();
  });

  it("rechaza decimales, negativos, vacío y texto", () => {
    expect(parseMileage("1.5")).toBeNull();
    expect(parseMileage("1,5")).toBeNull();
    expect(parseMileage("12.34")).toBeNull();
    expect(parseMileage("-5")).toBeNull();
    expect(parseMileage("")).toBeNull();
    expect(parseMileage("   ")).toBeNull();
    expect(parseMileage("12a")).toBeNull();
    expect(parseMileage("1e5")).toBeNull();
    expect(parseMileage(".123")).toBeNull();
  });
});

describe("vehicleIdSchema", () => {
  it("acepta un UUID y rechaza lo demás", () => {
    expect(vehicleIdSchema.safeParse("3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b").success).toBe(true);
    expect(vehicleIdSchema.safeParse("").success).toBe(false);
    expect(vehicleIdSchema.safeParse("nuevo").success).toBe(false);
    expect(vehicleIdSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("vehicleSchema", () => {
  it("normaliza la matrícula y deja vacíos los opcionales", () => {
    expect(vehicleSchema.parse(VALID_INPUT)).toEqual({
      plate: "1234BCD",
      make: "Seat",
      model: "Ibiza",
      year: null,
      vin: null,
      mileage: null,
    });
  });

  it("convierte y normaliza los opcionales", () => {
    expect(
      vehicleSchema.parse({
        plate: "m-1234-ab",
        make: "  Renault ",
        model: " Clio ",
        year: " 1998 ",
        vin: "vf1 bb05 cf2 3456 789",
        mileage: "187.000",
      }),
    ).toEqual({
      plate: "M1234AB",
      make: "Renault",
      model: "Clio",
      year: 1998,
      vin: "VF1BB05CF23456789",
      mileage: 187000,
    });
  });

  it("exige matrícula, marca y modelo", () => {
    const errors = fieldErrors({ ...VALID_INPUT, plate: " ", make: "", model: "" });
    expect(errors.plate).toEqual(["Escribe la matrícula."]);
    expect(errors.make).toEqual(["Escribe la marca."]);
    expect(errors.model).toEqual(["Escribe el modelo."]);
  });

  it("rechaza matrículas demasiado cortas, largas o con signos", () => {
    const message =
      "Escribe una matrícula de 2 a 12 letras o números (los espacios y guiones se quitan solos).";
    expect(fieldErrors({ ...VALID_INPUT, plate: "A" }).plate).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, plate: "A".repeat(13) }).plate).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, plate: "12/34" }).plate).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, plate: "--" }).plate).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, plate: "A B" }).plate).toBeUndefined();
  });

  it("limita la longitud de marca y modelo", () => {
    const longMake = "a".repeat(VEHICLE_MAKE_MAX_LENGTH);
    const longModel = "a".repeat(VEHICLE_MODEL_MAX_LENGTH);
    expect(fieldErrors({ ...VALID_INPUT, make: longMake, model: longModel })).toEqual({});
    const errors = fieldErrors({ ...VALID_INPUT, make: `${longMake}a`, model: `${longModel}a` });
    expect(errors.make).toEqual(["La marca no puede tener más de 60 caracteres."]);
    expect(errors.model).toEqual(["El modelo no puede tener más de 80 caracteres."]);
  });

  it("acepta años de 1900 al año actual más uno", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
    expect(fieldErrors({ ...VALID_INPUT, year: "1900" })).toEqual({});
    expect(fieldErrors({ ...VALID_INPUT, year: "2027" })).toEqual({});
    const message = "Escribe un año entre 1900 y 2027.";
    expect(fieldErrors({ ...VALID_INPUT, year: "1899" }).year).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, year: "2028" }).year).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, year: "0" }).year).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, year: "98" }).year).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, year: "2000.5" }).year).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, year: "dos mil" }).year).toEqual([message]);
  });

  it("calcula el año máximo al validar, no al cargar el módulo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
    expect(fieldErrors({ ...VALID_INPUT, year: "2031" })).toEqual({});
  });

  it("rechaza un VIN no válido", () => {
    expect(fieldErrors({ ...VALID_INPUT, vin: "VSSZZZ6JZ9R01234O" }).vin).toEqual([
      "El bastidor (VIN) tiene 17 letras o números, sin I, O ni Q.",
    ]);
    expect(fieldErrors({ ...VALID_INPUT, vin: "123" }).vin).toHaveLength(1);
  });

  it("rechaza kilómetros no válidos", () => {
    const message = "Escribe los kilómetros como un número entero, sin decimales.";
    expect(fieldErrors({ ...VALID_INPUT, mileage: "-1" }).mileage).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, mileage: "1,5" }).mileage).toEqual([message]);
    expect(fieldErrors({ ...VALID_INPUT, mileage: "10000000" }).mileage).toEqual([message]);
    expect(vehicleSchema.parse({ ...VALID_INPUT, mileage: "0" }).mileage).toBe(0);
  });

  it("rechaza campos ausentes o que no son texto", () => {
    const errors = fieldErrors({ plate: 42, make: null });
    expect(errors.plate).toEqual(["Escribe la matrícula."]);
    expect(errors.make).toEqual(["Escribe la marca."]);
    expect(errors.model).toEqual(["Escribe el modelo."]);
    expect(errors.year).toEqual(["El valor no es válido."]);
  });
});

describe("readVehicleFormValues", () => {
  it("lee los campos como texto y deja vacío lo que falta o no es texto", () => {
    const formData = new FormData();
    formData.set("plate", "1234 bcd");
    formData.set("make", "Seat");
    formData.set("vin", new Blob(["x"]));
    formData.set("other", "ignorado");
    expect(readVehicleFormValues(formData)).toEqual({
      ...EMPTY_VEHICLE_FORM_VALUES,
      plate: "1234 bcd",
      make: "Seat",
    });
  });

  it("recorta los textos enormes", () => {
    const formData = new FormData();
    formData.set("model", "a".repeat(10_000));
    expect(readVehicleFormValues(formData).model).toHaveLength(VEHICLE_MODEL_MAX_LENGTH + 1);
  });
});

describe("parsePlateSearch", () => {
  it("ignora mayúsculas, espacios, guiones y puntos", () => {
    expect(parsePlateSearch("1234 bcd")).toBe("1234BCD");
    expect(parsePlateSearch(" 34-b ")).toBe("34B");
    expect(parsePlateSearch("m.12")).toBe("M12");
  });

  it("devuelve null si no hay nada que buscar", () => {
    expect(parsePlateSearch("")).toBeNull();
    expect(parsePlateSearch("   ")).toBeNull();
    expect(parsePlateSearch(" - ")).toBeNull();
  });

  it("deja los demás signos (no coincidirán con ninguna matrícula)", () => {
    expect(parsePlateSearch("%")).toBe("%");
    expect(parsePlateSearch("12_3")).toBe("12_3");
  });

  it("limita la longitud del texto buscado", () => {
    expect(parsePlateSearch("a".repeat(500))).toHaveLength(SEARCH_QUERY_MAX_LENGTH);
  });
});
