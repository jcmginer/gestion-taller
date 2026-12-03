import { describe, expect, it } from "vitest";
import { isSessionMissing, isSessionRejected } from "./auth-session";

describe("isSessionMissing", () => {
  it("detecta que no hay sesión", () => {
    expect(isSessionMissing({ name: "AuthSessionMissingError", status: 400 })).toBe(true);
  });

  it("no confunde otros errores con la falta de sesión", () => {
    expect(isSessionMissing({ name: "AuthApiError", status: 403, code: "user_not_found" })).toBe(
      false,
    );
    expect(isSessionMissing({})).toBe(false);
  });
});

describe("isSessionRejected", () => {
  it("rechaza cuando no hay sesión", () => {
    expect(isSessionRejected({ name: "AuthSessionMissingError", status: 400 })).toBe(true);
  });

  it("rechaza un usuario borrado o una sesión revocada aunque el token siga vigente", () => {
    expect(isSessionRejected({ name: "AuthApiError", status: 403, code: "user_not_found" })).toBe(
      true,
    );
    expect(
      isSessionRejected({ name: "AuthApiError", status: 403, code: "session_not_found" }),
    ).toBe(true);
    expect(isSessionRejected({ name: "AuthApiError", status: 400, code: "bad_jwt" })).toBe(true);
  });

  it("rechaza un token caducado o con firma no válida", () => {
    expect(isSessionRejected({ name: "AuthInvalidJwtError", status: 400 })).toBe(true);
  });

  it("rechaza cualquier 401 o 403 de Auth", () => {
    expect(isSessionRejected({ status: 401 })).toBe(true);
    expect(isSessionRejected({ status: 403, code: "otro_codigo" })).toBe(true);
  });

  it("no rechaza errores transitorios (red o Auth no disponible)", () => {
    expect(isSessionRejected({ name: "AuthRetryableFetchError", status: 0 })).toBe(false);
    expect(isSessionRejected({ name: "AuthRetryableFetchError", status: 503 })).toBe(false);
    expect(isSessionRejected({ name: "AuthUnknownError", status: 500 })).toBe(false);
    expect(isSessionRejected({})).toBe(false);
  });

  it("no se deja engañar por códigos vacíos o heredados", () => {
    expect(isSessionRejected({ code: "" })).toBe(false);
    expect(isSessionRejected({ code: "toString" })).toBe(false);
  });
});
