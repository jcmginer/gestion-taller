import { describe, expect, it } from "vitest";
import { readWorkshopSettingsFormValues, workshopSettingsSchema } from "./workshops";

describe("workshopSettingsSchema", () => {
  it("convierte el precio por hora a céntimos", () => {
    expect(workshopSettingsSchema.parse({ hourlyRate: "45,50" })).toEqual({ hourlyRate: 4550 });
    expect(workshopSettingsSchema.parse({ hourlyRate: "0" })).toEqual({ hourlyRate: 0 });
  });

  it("el precio por hora es opcional", () => {
    expect(workshopSettingsSchema.parse({ hourlyRate: "" })).toEqual({ hourlyRate: null });
  });

  it("rechaza precios no válidos", () => {
    for (const hourlyRate of ["-10", "45,555", "cuarenta", "1000000"]) {
      expect(workshopSettingsSchema.safeParse({ hourlyRate }).success, hourlyRate).toBe(false);
    }
  });
});

describe("readWorkshopSettingsFormValues", () => {
  it("lee el campo como texto y lo que falta como vacío", () => {
    const formData = new FormData();
    formData.set("hourlyRate", "45,00");
    expect(readWorkshopSettingsFormValues(formData)).toEqual({ hourlyRate: "45,00" });
    expect(readWorkshopSettingsFormValues(new FormData())).toEqual({ hourlyRate: "" });
  });
});
