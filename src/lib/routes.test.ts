import { describe, expect, it } from "vitest";
import { isActivePath, isPublicPath, NAV_ITEMS } from "./routes";

describe("isPublicPath", () => {
  it("permite /login sin sesión", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/login/")).toBe(true);
  });

  it("protege el resto de rutas", () => {
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/customers")).toBe(false);
    expect(isPublicPath("/work-orders/123")).toBe(false);
    expect(isPublicPath("")).toBe(false);
  });

  it("no confunde rutas que solo empiezan igual", () => {
    expect(isPublicPath("/login-admin")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});

describe("isActivePath", () => {
  it("marca el panel solo en la raíz", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/", "/customers")).toBe(false);
  });

  it("marca una sección y sus subrutas", () => {
    expect(isActivePath("/customers", "/customers")).toBe(true);
    expect(isActivePath("/customers", "/customers/abc")).toBe(true);
    expect(isActivePath("/vehicles", "/customers")).toBe(false);
  });

  it("no confunde secciones que solo empiezan igual", () => {
    expect(isActivePath("/work-orders", "/work-orders-old")).toBe(false);
  });
});

describe("NAV_ITEMS", () => {
  it("incluye Panel, Clientes, Vehículos y Órdenes en ese orden", () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      "Panel",
      "Clientes",
      "Vehículos",
      "Órdenes",
    ]);
  });
});
