/** Hosts que apuntan a la propia máquina (IPv4, IPv6 y nombre). */
const LOCAL_HOSTNAMES: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Indica si una URL apunta a la propia máquina: `localhost`, `127.0.0.1` o `::1`,
 * con `http` o `https` y cualquier puerto.
 *
 * Analiza el host con `URL`, no con búsqueda de texto, para que no cuelen
 * `localhost.example.com`, `127.0.0.1.nip.io` ni `http://localhost@otro-host`.
 * Una URL con usuario o contraseña tampoco se acepta: la de Supabase local no los lleva.
 * Se usa para impedir que las pruebas e2e hablen con Supabase de producción (decisión 0004).
 */
export function isLocalUrl(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }
  if (url.username !== "" || url.password !== "") {
    return false;
  }
  return LOCAL_HOSTNAMES.includes(url.hostname);
}
