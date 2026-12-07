import { describe, expect, it } from "vitest";
import { CI_E2E_WORKERS, DEFAULT_LOCAL_E2E_WORKERS, resolveE2eWorkers } from "./e2e-workers";

describe("resolveE2eWorkers", () => {
  it("sin variable, usa el valor por defecto en local", () => {
    expect(resolveE2eWorkers({ value: undefined, ci: false })).toBe(DEFAULT_LOCAL_E2E_WORKERS);
  });

  it("sin variable, usa 1 trabajador en la CI", () => {
    expect(CI_E2E_WORKERS).toBe(1);
    expect(resolveE2eWorkers({ value: undefined, ci: true })).toBe(1);
  });

  it("el valor por defecto en local es un entero mayor o igual que 1", () => {
    expect(Number.isInteger(DEFAULT_LOCAL_E2E_WORKERS)).toBe(true);
    expect(DEFAULT_LOCAL_E2E_WORKERS).toBeGreaterThanOrEqual(1);
  });

  it("acepta enteros mayores o iguales que 1", () => {
    expect(resolveE2eWorkers({ value: "1", ci: false })).toBe(1);
    expect(resolveE2eWorkers({ value: "3", ci: false })).toBe(3);
    expect(resolveE2eWorkers({ value: "12", ci: false })).toBe(12);
  });

  it("la variable también manda en la CI", () => {
    expect(resolveE2eWorkers({ value: "2", ci: true })).toBe(2);
  });

  it("tolera espacios alrededor y ceros a la izquierda", () => {
    expect(resolveE2eWorkers({ value: " 2 ", ci: false })).toBe(2);
    expect(resolveE2eWorkers({ value: "02", ci: false })).toBe(2);
  });

  it("rechaza cero", () => {
    expect(() => resolveE2eWorkers({ value: "0", ci: false })).toThrow(/E2E_WORKERS vale «0»/);
  });

  it("rechaza la cadena vacía o solo espacios", () => {
    expect(() => resolveE2eWorkers({ value: "", ci: false })).toThrow(/entero mayor o igual que 1/);
    expect(() => resolveE2eWorkers({ value: "   ", ci: false })).toThrow(
      /entero mayor o igual que 1/,
    );
  });

  it("rechaza negativos, decimales, porcentajes y texto", () => {
    for (const value of ["-1", "1.5", "2.0", "50%", "dos", "2a", "1e2", "0x2", "+2", "Infinity"]) {
      expect(() => resolveE2eWorkers({ value, ci: false })).toThrow(/E2E_WORKERS/);
    }
  });

  it("rechaza números que no caben en un entero seguro", () => {
    expect(() => resolveE2eWorkers({ value: "99999999999999999999", ci: false })).toThrow(
      /E2E_WORKERS/,
    );
  });

  it("el error explica cómo corregirlo", () => {
    expect(() => resolveE2eWorkers({ value: "x", ci: true })).toThrow(/Cómo corregirlo/);
  });
});
