import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { createTestUser, deleteTestUser, loginThroughUi, type TestUser } from "./support/users";
import { seedCustomers, seedVehicles } from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller y sus datos).
  await page.close();
  await deleteTestUser(user);
});

/** Lista de vehículos: tarjetas en móvil y tabla en escritorio (solo una es visible). */
function vehicleList(page: Page) {
  return page.getByRole("region", { name: "Lista de vehículos" });
}

/**
 * Margen para la respuesta de una Server Action. Con la máquina cargada, el servidor de
 * desarrollo puede tardar más de los 5 s por defecto de `expect` (ver revisión 006).
 */
const SERVER_ACTION_TIMEOUT = 20_000;

/** Envía el formulario y espera a que el servidor responda (el botón deja de estar en «Guardando…»). */
async function submitForm(page: Page, buttonName: string) {
  await page.getByRole("button", { name: buttonName }).click();
  await expect(page.getByRole("button", { name: "Guardando…" })).toHaveCount(0, {
    timeout: SERVER_ACTION_TIMEOUT,
  });
}

function plateField(page: Page) {
  return page.getByLabel("Matrícula", { exact: true });
}

test("añade un vehículo desde la ficha del cliente validando los datos y abre su ficha", async ({
  page,
}) => {
  const [customerId] = await seedCustomers(user, [{ name: "Ana García", phone: "612345678" }]);
  await loginThroughUi(page, user);
  await page.goto(`/customers/${customerId}`);

  const vehicles = page.getByRole("region", { name: "Vehículos" });
  await expect(vehicles.getByText("Este cliente aún no tiene vehículos.")).toBeVisible();
  await vehicles.getByRole("link", { name: "Añadir vehículo" }).click();

  await expect(page.getByRole("heading", { name: "Nuevo vehículo", level: 1 })).toBeVisible();
  await expect(page.getByText("Cliente: Ana García")).toBeVisible();

  // Sin datos: errores junto a cada campo obligatorio.
  await submitForm(page, "Añadir vehículo");
  await expect(page.getByText("Escribe la matrícula.")).toBeVisible();
  await expect(page.getByText("Escribe la marca.")).toBeVisible();
  await expect(page.getByText("Escribe el modelo.")).toBeVisible();
  await expect(plateField(page)).toHaveAttribute("aria-invalid", "true");

  // Datos no válidos: se conservan los valores escritos y se explica cada error.
  await plateField(page).fill("A");
  await page.getByLabel("Marca", { exact: true }).fill("Seat");
  await page.getByLabel("Modelo", { exact: true }).fill("Ibiza");
  await page.getByLabel("Año (opcional)", { exact: true }).fill("1899");
  await page.getByLabel("Bastidor (VIN) (opcional)", { exact: true }).fill("VSSZZZ6JZ9R01234O");
  await page.getByLabel("Último kilometraje (opcional)", { exact: true }).fill("1,5");
  await submitForm(page, "Añadir vehículo");
  await expect(
    page.getByText(
      "Escribe una matrícula de 2 a 12 letras o números (los espacios y guiones se quitan solos).",
    ),
  ).toBeVisible();
  await expect(page.getByText(/^Escribe un año entre 1900 y \d{4}\.$/)).toBeVisible();
  await expect(
    page.getByText("El bastidor (VIN) tiene 17 letras o números, sin I, O ni Q."),
  ).toBeVisible();
  await expect(
    page.getByText("Escribe los kilómetros como un número entero, sin decimales."),
  ).toBeVisible();
  await expect(page.getByLabel("Marca", { exact: true })).toHaveValue("Seat");
  await expect(page.getByLabel("Año (opcional)", { exact: true })).toHaveValue("1899");

  // Datos válidos, en minúsculas y con separadores: se guarda normalizado y se abre la ficha.
  await plateField(page).fill("1234 bcd");
  await page.getByLabel("Año (opcional)", { exact: true }).fill("2015");
  await page.getByLabel("Bastidor (VIN) (opcional)", { exact: true }).fill("vsszzz6jz9r012345");
  await page.getByLabel("Último kilometraje (opcional)", { exact: true }).fill("123.456");
  await submitForm(page, "Añadir vehículo");

  await expect(page.getByRole("heading", { name: "1234BCD", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/vehicles\/[0-9a-f-]{36}$/);
  const data = page.getByRole("region", { name: "Datos del vehículo" });
  await expect(data.getByText("2015")).toBeVisible();
  await expect(data.getByText("VSSZZZ6JZ9R012345")).toBeVisible();
  await expect(data.getByText("123.456 km")).toBeVisible();
  const orders = page.getByRole("region", { name: "Historial de órdenes" });
  await expect(orders.getByText("Este vehículo aún no tiene órdenes de reparación.")).toBeVisible();
  await expect(page.getByRole("link", { name: "612 345 678" })).toHaveAttribute(
    "href",
    "tel:+34612345678",
  );

  // El cliente enlaza a su ficha, que ya lista el vehículo.
  await page.getByRole("link", { name: "Ana García" }).click();
  await expect(page).toHaveURL(`/customers/${customerId}`);
  await expect(vehicles.getByRole("link", { name: /1234BCD/ })).toBeVisible();
  await expect(vehicles.getByText("Seat Ibiza · 2015")).toBeVisible();

  // La misma matrícula escrita de otra forma no se puede repetir en el taller.
  await vehicles.getByRole("link", { name: "Añadir vehículo" }).click();
  await plateField(page).fill("1234-BCD");
  await page.getByLabel("Marca", { exact: true }).fill("Renault");
  await page.getByLabel("Modelo", { exact: true }).fill("Clio");
  await submitForm(page, "Añadir vehículo");
  await expect(
    page.getByText("Ya hay un vehículo con la matrícula 1234BCD en tu taller."),
  ).toBeVisible();
  await expect(plateField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(plateField(page)).toHaveValue("1234-BCD");

  // «Cancelar» vuelve a la ficha del cliente sin guardar.
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(`/customers/${customerId}`);
  await expect(vehicles.getByRole("link")).toHaveCount(2);
});

test("edita un vehículo desde su ficha", async ({ page }) => {
  const [customerId] = await seedCustomers(user, [{ name: "Luis Pérez", phone: "912345678" }]);
  const [vehicleId] = await seedVehicles(user, [
    {
      customer_id: customerId,
      plate: "1234BCD",
      make: "Seat",
      model: "Ibiza",
      year: 2015,
      last_mileage_km: 120000,
    },
    { customer_id: customerId, plate: "5678XYZ", make: "Renault", model: "Clio" },
  ]);
  await loginThroughUi(page, user);
  await page.goto(`/vehicles/${vehicleId}`);
  await page.getByRole("link", { name: "Editar" }).click();

  await expect(page.getByRole("heading", { name: "Editar vehículo", level: 1 })).toBeVisible();
  await expect(plateField(page)).toHaveValue("1234BCD");
  await expect(page.getByLabel("Año (opcional)", { exact: true })).toHaveValue("2015");
  await expect(page.getByLabel("Último kilometraje (opcional)", { exact: true })).toHaveValue(
    "120000",
  );

  // Sin matrícula: error junto al campo, y se conserva lo demás.
  await plateField(page).fill("");
  await submitForm(page, "Guardar cambios");
  await expect(page.getByText("Escribe la matrícula.")).toBeVisible();
  await expect(page.getByLabel("Marca", { exact: true })).toHaveValue("Seat");

  // La matrícula de otro vehículo del taller no se puede usar.
  await plateField(page).fill("5678 xyz");
  await submitForm(page, "Guardar cambios");
  await expect(
    page.getByText("Ya hay un vehículo con la matrícula 5678XYZ en tu taller."),
  ).toBeVisible();

  // Corregir una matrícula mal escrita y vaciar un opcional.
  await plateField(page).fill("1243-bcd");
  await page.getByLabel("Modelo", { exact: true }).fill("León");
  await page.getByLabel("Último kilometraje (opcional)", { exact: true }).fill("");
  await submitForm(page, "Guardar cambios");

  await expect(page).toHaveURL(`/vehicles/${vehicleId}`);
  await expect(page.getByRole("heading", { name: "1243BCD", level: 1 })).toBeVisible();
  await expect(page.getByText("Seat León").first()).toBeVisible();
  const data = page.getByRole("region", { name: "Datos del vehículo" });
  await expect(data.getByText("Sin indicar")).toHaveCount(2);

  // «Cancelar» vuelve a la ficha sin guardar.
  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Marca", { exact: true }).fill("No se guarda");
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page.getByRole("heading", { name: "1243BCD", level: 1 })).toBeVisible();
  await expect(page.getByText("No se guarda")).toHaveCount(0);
});

test("busca vehículos por matrícula completa o parcial", async ({ page }) => {
  const [anaId, luisId] = await seedCustomers(user, [
    { name: "Ana García", phone: "612345678" },
    { name: "Luis Pérez", phone: "912000111" },
  ]);
  await loginThroughUi(page, user);
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Vehículos" })
    .click();
  await expect(page).toHaveURL("/vehicles");
  await expect(
    page.getByText("Aún no tienes vehículos. Añádelos desde la ficha de cada cliente."),
  ).toBeVisible();

  const [ibizaId] = await seedVehicles(user, [
    { customer_id: anaId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
    { customer_id: anaId, plate: "M5678AB", make: "Renault", model: "Clio" },
    { customer_id: luisId, plate: "9934BCF", make: "Ford", model: "Focus" },
  ]);
  await page.reload();

  const list = vehicleList(page);
  await expect(list.getByText("3 vehículos")).toBeVisible();
  // Cada resultado muestra matrícula, marca y modelo, y el cliente.
  const ibiza = list.getByRole("link", { name: /1234BCD/ }).filter({ visible: true });
  await expect(ibiza).toBeVisible();
  await expect(list.getByText(/Seat Ibiza/).filter({ visible: true })).toBeVisible();
  await expect(list.getByText(/Luis Pérez/).filter({ visible: true })).toBeVisible();

  const searchBox = page.getByRole("searchbox", { name: "Buscar por matrícula" });

  // Matrícula completa escrita en minúsculas y con espacio.
  await searchBox.fill("1234 bcd");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/vehicles?q=1234+bcd");
  await expect(list.getByText("1 vehículo para «1234 bcd»")).toBeVisible();
  await expect(list.getByRole("link", { name: /1234BCD/ }).filter({ visible: true })).toBeVisible();
  await expect(list.getByRole("link", { name: /9934BCF/ })).toHaveCount(0);

  // Parcial, con guion: coincide en dos matrículas de clientes distintos.
  await searchBox.fill("34-b");
  await searchBox.press("Enter");
  await expect(page).toHaveURL("/vehicles?q=34-b");
  await expect(list.getByText("2 vehículos para «34-b»")).toBeVisible();
  await expect(list.getByRole("link", { name: /M5678AB/ })).toHaveCount(0);

  // La búsqueda se puede compartir: al abrir la URL se ve el mismo resultado.
  await page.goto("/vehicles?q=m56");
  await expect(searchBox).toHaveValue("m56");
  await expect(list.getByText("1 vehículo para «m56»")).toBeVisible();
  await expect(list.getByText(/Renault Clio/).filter({ visible: true })).toBeVisible();

  // Sin resultados (los comodines no se interpretan).
  await searchBox.fill("%");
  await searchBox.press("Enter");
  await expect(
    page.getByText("No hay vehículos con una matrícula que contenga «%»."),
  ).toBeVisible();

  // Volver a la lista completa y abrir un resultado.
  await page.getByRole("link", { name: "Ver todos los vehículos" }).click();
  await expect(page).toHaveURL("/vehicles");
  await expect(searchBox).toHaveValue("");
  await expect(list.getByText("3 vehículos")).toBeVisible();
  await list
    .getByRole("link", { name: /1234BCD/ })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/vehicles/${ibizaId}`);
  await expect(page.getByRole("heading", { name: "1234BCD", level: 1 })).toBeVisible();
});

test("un vehículo o un cliente de otro taller muestra «no encontrado»", async ({ page }) => {
  const other = await createTestUser();
  try {
    const [foreignCustomerId] = await seedCustomers(other, [{ name: "Ajeno", phone: "612345678" }]);
    const [foreignVehicleId] = await seedVehicles(other, [
      { customer_id: foreignCustomerId, plate: "9999ZZZ", make: "Opel", model: "Corsa" },
    ]);
    await seedCustomers(user, []);
    await loginThroughUi(page, user);

    for (const path of [
      `/vehicles/${foreignVehicleId}`,
      `/vehicles/${foreignVehicleId}/edit`,
      "/vehicles/no-es-un-id",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Vehículo no encontrado" })).toBeVisible();
      await expect(page.getByText("9999ZZZ")).toHaveCount(0);
    }

    // No se puede abrir el alta de vehículo para un cliente ajeno.
    await page.goto(`/customers/${foreignCustomerId}/vehicles/new`);
    await expect(page.getByRole("heading", { name: "Cliente no encontrado" })).toBeVisible();
    await expect(page.getByText("Ajeno")).toHaveCount(0);

    // La búsqueda tampoco encuentra vehículos de otro taller.
    await page.goto("/vehicles?q=9999");
    await expect(
      page.getByText("No hay vehículos con una matrícula que contenga «9999»."),
    ).toBeVisible();
  } finally {
    await deleteTestUser(other);
  }
});

test("las pantallas de vehículos caben en 360 px y sus controles miden al menos 44 px", async ({
  page,
}) => {
  const [customerId] = await seedCustomers(user, [
    {
      name: "Talleres y Recambios del Mediterráneo Sociedad Limitada Unipersonal",
      phone: "612345678",
    },
  ]);
  const [vehicleId] = await seedVehicles(user, [
    {
      customer_id: customerId,
      plate: "ABCDEFGHJK12",
      make: "Mercedes-Benz Vehículos Industriales y Comerciales",
      model: "Sprinter 319 CDI Furgón Largo Techo Elevado Tracción Trasera Versión Especial",
      year: 2020,
      vin: "WDB9066331S123456",
      last_mileage_km: 9999999,
    },
  ]);
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);

  for (const path of [
    "/vehicles",
    "/vehicles?q=abc",
    `/vehicles/${vehicleId}`,
    `/vehicles/${vehicleId}/edit`,
    `/customers/${customerId}`,
    `/customers/${customerId}/vehicles/new`,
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
