import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  GENERIC_LOGIN_ERROR_MESSAGE,
  INVALID_CREDENTIALS_MESSAGE,
  loginErrorMessage,
  loginSchema,
} from "./login";

function fieldErrors(input: unknown) {
  const result = loginSchema.safeParse(input);
  if (result.success) {
    return {};
  }
  return z.flattenError(result.error).fieldErrors;
}

describe("loginSchema", () => {
  it("acepta un email y una contraseña válidos y recorta espacios del email", () => {
    const result = loginSchema.safeParse({ email: "  taller@example.com ", password: "secreta" });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ email: "taller@example.com", password: "secreta" });
  });

  it("exige el email", () => {
    expect(fieldErrors({ email: "", password: "x" }).email).toEqual(["Escribe tu email."]);
    expect(fieldErrors({ email: "   ", password: "x" }).email).toEqual(["Escribe tu email."]);
  });

  it("rechaza un email con formato no válido", () => {
    expect(fieldErrors({ email: "taller", password: "x" }).email).toEqual([
      "Escribe un email válido.",
    ]);
  });

  it("rechaza un email demasiado largo", () => {
    const email = `${"a".repeat(250)}@example.com`;
    expect(fieldErrors({ email, password: "x" }).email).toEqual(["El email es demasiado largo."]);
  });

  it("exige la contraseña", () => {
    expect(fieldErrors({ email: "taller@example.com", password: "" }).password).toEqual([
      "Escribe tu contraseña.",
    ]);
  });

  it("rechaza una contraseña de más de 72 caracteres", () => {
    expect(fieldErrors({ email: "taller@example.com", password: "a".repeat(73) }).password).toEqual(
      ["La contraseña es demasiado larga."],
    );
  });

  it("rechaza campos ausentes o que no son texto", () => {
    const errors = fieldErrors({ email: null, password: 42 });
    expect(errors.email).toEqual(["Escribe tu email."]);
    expect(errors.password).toEqual(["Escribe tu contraseña."]);
    expect(fieldErrors({}).email).toEqual(["Escribe tu email."]);
  });
});

describe("loginErrorMessage", () => {
  it("traduce credenciales incorrectas", () => {
    expect(loginErrorMessage("invalid_credentials")).toBe(INVALID_CREDENTIALS_MESSAGE);
  });

  it("no revela si el usuario existe", () => {
    expect(loginErrorMessage("user_not_found")).toBe(INVALID_CREDENTIALS_MESSAGE);
  });

  it("traduce el límite de intentos", () => {
    expect(loginErrorMessage("over_request_rate_limit")).toMatch(/Demasiados intentos/);
  });

  it("devuelve un mensaje genérico para códigos desconocidos o ausentes", () => {
    expect(loginErrorMessage("unexpected_failure")).toBe(GENERIC_LOGIN_ERROR_MESSAGE);
    expect(loginErrorMessage("")).toBe(GENERIC_LOGIN_ERROR_MESSAGE);
    expect(loginErrorMessage(undefined)).toBe(GENERIC_LOGIN_ERROR_MESSAGE);
  });

  it("no se deja engañar por propiedades heredadas", () => {
    expect(loginErrorMessage("toString")).toBe(GENERIC_LOGIN_ERROR_MESSAGE);
    expect(loginErrorMessage("__proto__")).toBe(GENERIC_LOGIN_ERROR_MESSAGE);
  });
});
