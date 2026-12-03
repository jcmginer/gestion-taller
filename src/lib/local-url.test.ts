import { describe, expect, it } from "vitest";
import { isLocalUrl } from "./local-url";

describe("isLocalUrl", () => {
  it("acepta localhost, 127.0.0.1 y ::1", () => {
    expect(isLocalUrl("http://localhost")).toBe(true);
    expect(isLocalUrl("http://127.0.0.1")).toBe(true);
    expect(isLocalUrl("http://[::1]")).toBe(true);
  });

  it("acepta cualquier puerto, ruta y barra final", () => {
    expect(isLocalUrl("http://127.0.0.1:54321")).toBe(true);
    expect(isLocalUrl("http://localhost:3100/")).toBe(true);
    expect(isLocalUrl("http://[::1]:54321/rest/v1")).toBe(true);
  });

  it("acepta https", () => {
    expect(isLocalUrl("https://localhost:54321")).toBe(true);
    expect(isLocalUrl("https://127.0.0.1")).toBe(true);
  });

  it("no distingue mayúsculas en el host ni en el protocolo", () => {
    expect(isLocalUrl("HTTP://LOCALHOST:54321")).toBe(true);
    expect(isLocalUrl("http://LocalHost")).toBe(true);
  });

  it("tolera espacios alrededor", () => {
    expect(isLocalUrl("  http://127.0.0.1:54321  ")).toBe(true);
  });

  it("rechaza vacío o ausente", () => {
    expect(isLocalUrl(undefined)).toBe(false);
    expect(isLocalUrl("")).toBe(false);
    expect(isLocalUrl("   ")).toBe(false);
  });

  it("rechaza URLs no válidas o sin protocolo", () => {
    expect(isLocalUrl("no es una url")).toBe(false);
    expect(isLocalUrl("localhost:54321")).toBe(false);
    expect(isLocalUrl("127.0.0.1:54321")).toBe(false);
    expect(isLocalUrl("http://")).toBe(false);
  });

  it("rechaza protocolos que no son http ni https", () => {
    expect(isLocalUrl("ftp://localhost")).toBe(false);
    expect(isLocalUrl("file:///localhost")).toBe(false);
    expect(isLocalUrl("javascript:alert('localhost')")).toBe(false);
  });

  it("rechaza hosts remotos, aunque sean de Supabase", () => {
    expect(isLocalUrl("https://proyecto.supabase.co")).toBe(false);
    expect(isLocalUrl("https://ejemplo-no-local.invalid")).toBe(false);
  });

  it("rechaza dominios que solo empiezan o terminan como un host local", () => {
    expect(isLocalUrl("http://localhost.example.com")).toBe(false);
    expect(isLocalUrl("http://127.0.0.1.nip.io")).toBe(false);
    expect(isLocalUrl("http://evil.com/localhost")).toBe(false);
    expect(isLocalUrl("http://evil.com/?host=127.0.0.1")).toBe(false);
    expect(isLocalUrl("http://mylocalhost")).toBe(false);
  });

  it("rechaza un host local usado como usuario de otro host", () => {
    expect(isLocalUrl("http://localhost@evil.com")).toBe(false);
    expect(isLocalUrl("http://127.0.0.1:54321@evil.com")).toBe(false);
  });

  it("rechaza URLs locales con usuario o contraseña", () => {
    expect(isLocalUrl("http://user@localhost")).toBe(false);
    expect(isLocalUrl("http://user:pass@127.0.0.1:54321")).toBe(false);
  });

  it("rechaza otras direcciones de red", () => {
    expect(isLocalUrl("http://0.0.0.0")).toBe(false);
    expect(isLocalUrl("http://192.168.1.10")).toBe(false);
    expect(isLocalUrl("http://[::2]")).toBe(false);
  });
});
