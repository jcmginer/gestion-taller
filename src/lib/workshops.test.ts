import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  readWorkshopSettingsFormValues,
  WORKSHOP_ADDRESS_MAX_LENGTH,
  WORKSHOP_NAME_MAX_LENGTH,
  type WorkshopSettingsFormValues,
  workshopSettingsSchema,
} from "./workshops";

const EMPTY: WorkshopSettingsFormValues = {
  name: "",
  taxId: "",
  hourlyRate: "",
  address: "",
  phone: "",
  email: "",
};

/** Lo mínimo para guardar: solo el nombre (el resto es opcional). */
const BASE: WorkshopSettingsFormValues = { ...EMPTY, name: "Mi taller" };

function fieldErrors(values: Partial<WorkshopSettingsFormValues>) {
  const result = workshopSettingsSchema.safeParse({ ...BASE, ...values });
  return result.success ? {} : z.flattenError(result.error).fieldErrors;
}

describe("workshopSettingsSchema", () => {
  it("convierte el precio por hora a céntimos", () => {
    expect(workshopSettingsSchema.parse({ ...BASE, hourlyRate: "45,50" }).hourlyRate).toBe(4550);
    expect(workshopSettingsSchema.parse({ ...BASE, hourlyRate: "0" }).hourlyRate).toBe(0);
  });

  it("salvo el nombre, todo es opcional: vacío o con espacios queda en null", () => {
    expect(workshopSettingsSchema.parse(BASE)).toEqual({
      name: "Mi taller",
      taxId: null,
      hourlyRate: null,
      address: null,
      phone: null,
      email: null,
    });
    expect(
      workshopSettingsSchema.parse({
        name: " Mi taller ",
        taxId: "  ",
        hourlyRate: "",
        address: "  ",
        phone: " ",
        email: "\t",
      }),
    ).toEqual({
      name: "Mi taller",
      taxId: null,
      hourlyRate: null,
      address: null,
      phone: null,
      email: null,
    });
  });

  it("el nombre es obligatorio, se recorta y admite hasta 120 caracteres", () => {
    expect(workshopSettingsSchema.parse({ ...BASE, name: "  Talleres Pérez " }).name).toBe(
      "Talleres Pérez",
    );
    const longest = "a".repeat(WORKSHOP_NAME_MAX_LENGTH);
    expect(workshopSettingsSchema.parse({ ...BASE, name: longest }).name).toBe(longest);
    for (const name of ["", "   "]) {
      expect(fieldErrors({ name }).name, JSON.stringify(name)).toEqual([
        "Escribe el nombre del taller.",
      ]);
    }
    expect(fieldErrors({ name: "a".repeat(WORKSHOP_NAME_MAX_LENGTH + 1) }).name).toEqual([
      "El nombre no puede tener más de 120 caracteres.",
    ]);
  });

  it("normaliza el CIF o NIF como el de los clientes", () => {
    expect(workshopSettingsSchema.parse({ ...BASE, taxId: " b-12.345.674 " }).taxId).toBe(
      "B12345674",
    );
    expect(workshopSettingsSchema.parse({ ...BASE, taxId: "12345678z" }).taxId).toBe("12345678Z");
    expect(workshopSettingsSchema.parse({ ...BASE, taxId: "x1234567l" }).taxId).toBe("X1234567L");
  });

  it("el CIF o NIF normalizado cumple el formato de la base de datos (9 caracteres)", () => {
    for (const taxId of ["B12345674", "b 1234567 4", "12345678-Z"]) {
      expect(workshopSettingsSchema.parse({ ...BASE, taxId }).taxId, taxId).toMatch(
        /^[A-Z0-9]{9}$/,
      );
    }
  });

  it("rechaza un CIF o NIF con formato o control no válidos", () => {
    for (const taxId of ["B12345675", "12345678A", "B1234567", "ABCDEFGHI", "123456789"]) {
      expect(fieldErrors({ taxId }).taxId, taxId).toEqual([
        "Escribe un NIF, NIE o CIF válido (revisa la letra o el dígito final).",
      ]);
    }
  });

  it("rechaza precios no válidos", () => {
    for (const hourlyRate of ["-10", "45,555", "cuarenta", "1000000"]) {
      expect(fieldErrors({ hourlyRate }).hourlyRate, hourlyRate).toBeDefined();
    }
  });

  it("guarda la dirección recortada y admite hasta 200 caracteres", () => {
    expect(
      workshopSettingsSchema.parse({ ...BASE, address: "  Calle Mayor 1, 46001 Valencia " })
        .address,
    ).toBe("Calle Mayor 1, 46001 Valencia");
    const longest = "a".repeat(WORKSHOP_ADDRESS_MAX_LENGTH);
    expect(workshopSettingsSchema.parse({ ...BASE, address: longest }).address).toBe(longest);
  });

  it("rechaza una dirección de más de 200 caracteres", () => {
    expect(fieldErrors({ address: "a".repeat(WORKSHOP_ADDRESS_MAX_LENGTH + 1) }).address).toEqual([
      "La dirección no puede tener más de 200 caracteres.",
    ]);
  });

  it("normaliza el teléfono como el de los clientes", () => {
    for (const phone of ["612345678", "612 34 56 78", "+34 961-234-567", "961.234.567"]) {
      expect(workshopSettingsSchema.parse({ ...BASE, phone }).phone, phone).toMatch(/^[69]\d{8}$/);
    }
    expect(workshopSettingsSchema.parse({ ...BASE, phone: "+34 961 23 45 67" }).phone).toBe(
      "961234567",
    );
  });

  it("rechaza teléfonos no válidos", () => {
    for (const phone of ["512345678", "61234567", "6123456789", "+33612345678", "teléfono"]) {
      expect(fieldErrors({ phone }).phone, phone).toEqual([
        "Escribe un teléfono español de 9 dígitos que empiece por 6, 7, 8 o 9.",
      ]);
    }
  });

  it("guarda el email recortado y rechaza los no válidos o demasiado largos", () => {
    expect(workshopSettingsSchema.parse({ ...BASE, email: " taller@example.com " }).email).toBe(
      "taller@example.com",
    );
    for (const email of ["taller@", "taller.example.com", "a b@example.com"]) {
      expect(fieldErrors({ email }).email, email).toEqual(["Escribe un email válido."]);
    }
    const long = `${"a".repeat(250)}@example.com`;
    expect(fieldErrors({ email: long }).email).toContain("El email es demasiado largo.");
  });

  it("rechaza valores que no son texto", () => {
    const result = workshopSettingsSchema.safeParse({ hourlyRate: "", address: 1, phone: null });
    expect(result.success).toBe(false);
  });
});

describe("readWorkshopSettingsFormValues", () => {
  it("lee los campos como texto y lo que falta como vacío", () => {
    const formData = new FormData();
    formData.set("name", "Talleres Pérez");
    formData.set("taxId", "B12345674");
    formData.set("hourlyRate", "45,00");
    formData.set("address", "Calle Mayor 1");
    formData.set("phone", "612 345 678");
    formData.set("email", new Blob(["x"]));
    expect(readWorkshopSettingsFormValues(formData)).toEqual({
      name: "Talleres Pérez",
      taxId: "B12345674",
      hourlyRate: "45,00",
      address: "Calle Mayor 1",
      phone: "612 345 678",
      email: "",
    });
    expect(readWorkshopSettingsFormValues(new FormData())).toEqual(EMPTY);
  });

  it("recorta lo escrito a un carácter más del máximo (para que la validación lo rechace)", () => {
    const formData = new FormData();
    formData.set("address", "a".repeat(500));
    expect(readWorkshopSettingsFormValues(formData).address).toHaveLength(
      WORKSHOP_ADDRESS_MAX_LENGTH + 1,
    );
  });
});
