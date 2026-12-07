import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { createTestUser, deleteTestUser, loginThroughUi, type TestUser } from "./support/users";
import { seedCustomers } from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller y sus clientes).
  await page.close();
  await deleteTestUser(user);
});

/** Lista de clientes: tarjetas en móvil y tabla en escritorio (solo una es visible). */
function customerList(page: Page) {
  return page.getByRole("region", { name: "Lista de clientes" });
}

test("da de alta un cliente validando los datos y abre su ficha", async ({ page }) => {
  await loginThroughUi(page, user);
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Clientes" })
    .click();
  await expect(page).toHaveURL("/customers");
  await expect(page.getByText("Aún no tienes clientes.")).toBeVisible();

  await page.getByRole("link", { name: "Nuevo cliente" }).click();
  await expect(page.getByRole("heading", { name: "Nuevo cliente", level: 1 })).toBeVisible();

  // Sin datos: errores junto a cada campo obligatorio.
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.getByText("Escribe el nombre del cliente.")).toBeVisible();
  await expect(page.getByText("Escribe el teléfono del cliente.")).toBeVisible();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveAttribute("aria-invalid", "true");

  // Datos no válidos: se conservan los valores escritos y se explica el error.
  await page.getByLabel("Nombre", { exact: true }).fill("Ana García");
  await page.getByLabel("Teléfono", { exact: true }).fill("512 345 678");
  await page.getByLabel("Email (opcional)", { exact: true }).fill("ana@");
  await page.getByLabel("NIF, NIE o CIF (opcional)", { exact: true }).fill("12345678A");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(
    page.getByText("Escribe un teléfono español de 9 dígitos que empiece por 6, 7, 8 o 9."),
  ).toBeVisible();
  await expect(page.getByText("Escribe un email válido.")).toBeVisible();
  await expect(
    page.getByText("Escribe un NIF, NIE o CIF válido (revisa la letra o el dígito final)."),
  ).toBeVisible();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Ana García");
  await expect(page.getByLabel("Teléfono", { exact: true })).toHaveValue("512 345 678");

  // Datos válidos, con prefijo y separadores: se guarda y se abre la ficha.
  await page.getByLabel("Teléfono", { exact: true }).fill("+34 612-34-56-78");
  await page.getByLabel("Email (opcional)", { exact: true }).fill("ana@example.com");
  await page.getByLabel("NIF, NIE o CIF (opcional)", { exact: true }).fill("12345678z");
  await page.getByLabel("Notas (opcional)", { exact: true }).fill("Avisar por la tarde");
  await page.getByRole("button", { name: "Dar de alta" }).click();

  await expect(page.getByRole("heading", { name: "Ana García", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: "612 345 678" })).toHaveAttribute(
    "href",
    "tel:+34612345678",
  );
  await expect(page.getByRole("link", { name: "ana@example.com" })).toBeVisible();
  await expect(page.getByText("12345678Z")).toBeVisible();
  await expect(page.getByText("Avisar por la tarde")).toBeVisible();
  const vehicles = page.getByRole("region", { name: "Vehículos" });
  await expect(vehicles.getByText("Este cliente aún no tiene vehículos.")).toBeVisible();

  await page.getByRole("link", { name: "Volver a clientes" }).click();
  await expect(page).toHaveURL("/customers");
  await expect(customerList(page).getByRole("link", { name: /Ana García/ })).toBeVisible();
  await expect(customerList(page).getByText("612 345 678").filter({ visible: true })).toBeVisible();
});

test("edita un cliente desde su ficha", async ({ page }) => {
  const [customerId] = await seedCustomers(user, [
    { name: "Luis Pérez", phone: "912345678", email: "luis@example.com", notes: "Antiguo" },
  ]);
  await loginThroughUi(page, user);
  await page.goto(`/customers/${customerId}`);
  await page.getByRole("link", { name: "Editar" }).click();

  await expect(page.getByRole("heading", { name: "Editar cliente", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Luis Pérez");
  await expect(page.getByLabel("Teléfono", { exact: true })).toHaveValue("912345678");

  await page.getByLabel("Teléfono", { exact: true }).fill("");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Escribe el teléfono del cliente.")).toBeVisible();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Luis Pérez");

  await page.getByLabel("Nombre", { exact: true }).fill("Luis Pérez Gómez");
  await page.getByLabel("Teléfono", { exact: true }).fill("698 76 54 32");
  await page.getByLabel("Email (opcional)", { exact: true }).fill("");
  await page.getByLabel("NIF, NIE o CIF (opcional)", { exact: true }).fill("B-12345674");
  await page.getByLabel("Notas (opcional)", { exact: true }).fill("");
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(page).toHaveURL(`/customers/${customerId}`);
  await expect(page.getByRole("heading", { name: "Luis Pérez Gómez", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "698 765 432" })).toBeVisible();
  await expect(page.getByText("B12345674")).toBeVisible();
  await expect(page.getByText("Sin notas")).toBeVisible();
  await expect(page.getByRole("link", { name: "luis@example.com" })).toHaveCount(0);

  // «Cancelar» vuelve a la ficha sin guardar.
  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("No se guarda");
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page.getByRole("heading", { name: "Luis Pérez Gómez", level: 1 })).toBeVisible();
});

test("busca clientes por nombre o por teléfono", async ({ page }) => {
  await seedCustomers(user, [
    { name: "Ana García", phone: "612345678" },
    { name: "Luis Pérez", phone: "912000111" },
    { name: "Marta Ruiz", phone: "698000222" },
  ]);
  await loginThroughUi(page, user);
  await page.goto("/customers");

  const list = customerList(page);
  await expect(list.getByText("3 clientes")).toBeVisible();

  const searchBox = page.getByRole("searchbox", { name: "Buscar por nombre o teléfono" });

  // Nombre parcial, sin distinguir mayúsculas.
  await searchBox.fill("GARC");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/customers?q=GARC");
  await expect(list.getByText("1 cliente para «GARC»")).toBeVisible();
  await expect(list.getByRole("link", { name: /Ana García/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Luis Pérez/ })).toHaveCount(0);

  // Sin tildes encuentra el nombre con tildes, y al revés.
  await searchBox.fill("garcia");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/customers?q=garcia");
  await expect(list.getByText("1 cliente para «garcia»")).toBeVisible();
  await expect(list.getByRole("link", { name: /Ana García/ })).toBeVisible();
  await searchBox.fill("RUÍZ");
  await searchBox.press("Enter");
  await expect(list.getByText("1 cliente para «RUÍZ»")).toBeVisible();
  await expect(list.getByRole("link", { name: /Marta Ruiz/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Ana García/ })).toHaveCount(0);

  // Teléfono parcial con espacios.
  await searchBox.fill("000 2");
  await searchBox.press("Enter");
  await expect(page).toHaveURL("/customers?q=000+2");
  await expect(list.getByRole("link", { name: /Marta Ruiz/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Ana García/ })).toHaveCount(0);

  // La búsqueda se puede compartir: al abrir la URL se ve el mismo resultado.
  await page.goto("/customers?q=000");
  await expect(searchBox).toHaveValue("000");
  await expect(list.getByText("2 clientes para «000»")).toBeVisible();

  // Sin resultados.
  await searchBox.fill("Zacarías");
  await searchBox.press("Enter");
  await expect(page.getByText("No hay clientes que coincidan con «Zacarías».")).toBeVisible();

  // Volver a la lista completa.
  await page.getByRole("link", { name: "Ver todos los clientes" }).click();
  await expect(page).toHaveURL("/customers");
  await expect(searchBox).toHaveValue("");
  await expect(list.getByText("3 clientes")).toBeVisible();
});

test("un cliente que no existe o es de otro taller muestra «Cliente no encontrado»", async ({
  page,
}) => {
  const other = await createTestUser();
  try {
    const [foreignId] = await seedCustomers(other, [{ name: "Ajeno", phone: "612345678" }]);
    await loginThroughUi(page, user);

    for (const path of [
      `/customers/${foreignId}`,
      `/customers/${foreignId}/edit`,
      "/customers/no-es-un-id",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Cliente no encontrado" })).toBeVisible();
      await expect(page.getByText("Ajeno")).toHaveCount(0);
    }
  } finally {
    await deleteTestUser(other);
  }
});

test("las pantallas de clientes caben en 360 px y sus controles miden al menos 44 px", async ({
  page,
}) => {
  const [customerId] = await seedCustomers(user, [
    {
      name: "Talleres y Recambios del Mediterráneo Sociedad Limitada Unipersonal",
      phone: "612345678",
      email: "administracion.talleres-y-recambios-del-mediterraneo@example.com",
      notes: "Notas muy largas ".repeat(20),
    },
  ]);
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);

  for (const path of [
    "/customers",
    "/customers/new",
    `/customers/${customerId}`,
    `/customers/${customerId}/edit`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);

    const controls = page.getByRole("main").locator("a:visible, button:visible, input:visible");
    for (const control of await controls.all()) {
      const box = await control.boundingBox();
      expect(box?.height, `${path}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
      expect(box?.width, `${path}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
    }
  }
});
