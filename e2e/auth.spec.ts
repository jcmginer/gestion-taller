import { expect, test } from "./support/test";
import { createTestUser, deleteTestUser, loginThroughUi, type TestUser } from "./support/users";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario para no dejar peticiones a medias.
  await page.close();
  await deleteTestUser(user);
});

test("sin sesión, las rutas privadas redirigen a /login", async ({ page }) => {
  for (const path of ["/", "/customers", "/vehicles", "/work-orders"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
});

test("con credenciales incorrectas muestra un error en español", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contraseña").fill(`${user.password}-incorrecta`);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "Email o contraseña incorrectos." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email")).toHaveValue(user.email);
});

test("valida los campos y muestra el error junto a cada uno", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("no-es-un-email");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("Escribe un email válido.")).toBeVisible();
  await expect(page.getByText("Escribe tu contraseña.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
});

test("inicia sesión, crea el taller al primer acceso y navega por las secciones", async ({
  page,
}) => {
  await loginThroughUi(page, user);

  await expect(page.getByRole("heading", { name: "Panel", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mi taller" })).toBeVisible();
  await expect(page.getByTestId("workshop-name")).toHaveText("Mi taller");

  const nav = page.getByRole("navigation", { name: "Principal" });
  for (const [label, path] of [
    ["Clientes", "/customers"],
    ["Vehículos", "/vehicles"],
    ["Órdenes", "/work-orders"],
    ["Panel", "/"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { name: label, level: 1 })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }

  // Con sesión, /login lleva al panel. Se comprueba con la misma sesión del navegador
  // pero sin navegar: WebKit da por interrumpida la navegación al seguir la redirección.
  const response = await page.request.get("/login", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers()["location"], page.url()).pathname).toBe("/");
});

test("cierra sesión y vuelve a pedir credenciales", async ({ page }) => {
  await loginThroughUi(page, user);

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/customers");
  await expect(page).toHaveURL(/\/login$/);
});

test("la navegación no provoca scroll horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  const links = page.getByRole("navigation", { name: "Principal" }).getByRole("link");
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test("si el administrador borra el usuario, la sesión se cierra sin bucles", async ({ page }) => {
  await loginThroughUi(page, user);
  await deleteTestUser(user);

  // Se cuentan las cargas reales de página (no los eventos de pintado, que se repiten).
  const documentRequests: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      documentRequests.push(new URL(request.url()).pathname);
    }
  });

  await page.goto("/customers");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

  // Una vez en /login no se vuelve a navegar: no hay redirecciones repetidas.
  const settled = documentRequests.length;
  await page.waitForTimeout(2_000);
  expect(documentRequests.slice(settled)).toEqual([]);
  expect(documentRequests).toEqual(["/customers", "/login"]);
  await expect(page).toHaveURL(/\/login$/);

  // Las cookies de la sesión rechazada se han borrado.
  const authCookies = (await page.context().cookies()).filter((cookie) =>
    cookie.name.startsWith("sb-"),
  );
  expect(authCookies).toEqual([]);
});
