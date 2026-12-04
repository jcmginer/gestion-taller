import type { Page } from "@playwright/test";
import { expect, SERVER_ACTION_TIMEOUT, submitForm, test } from "./support/test";
import {
  createTestUser,
  deleteTestUser,
  loginThroughUi,
  signedInClient,
  type TestUser,
} from "./support/users";
import { seedCustomers, seedVehicles, seedWorkOrders, setHourlyRate } from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller y sus datos).
  await page.close();
  await deleteTestUser(user);
});

/** Año actual en España: el que lleva el número de las órdenes. */
function madridYear(): string {
  return new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Europe/Madrid" }).format(
    new Date(),
  );
}

/** Importe tal como lo muestra la app («129,30 €», con espacio duro antes del símbolo). */
function euros(amount: string): RegExp {
  return new RegExp(`^${amount.replace(/\./g, "\\.")}\\s€$`);
}

/** Comprueba la base imponible, el IVA y el total de la orden abierta. */
async function expectTotals(page: Page, base: string, vat: string, total: string) {
  const totals = page.getByRole("region", { name: "Totales" });
  await expect(totals.getByRole("term")).toHaveText(["Base imponible", "IVA (21 %)", "Total"]);
  await expect(totals.getByRole("definition")).toHaveText([euros(base), euros(vat), euros(total)]);
}

/**
 * Campo de texto visible por su etiqueta. Next.js conserva ocultas las pantallas anteriores,
 * así que `getByLabel` podría encontrar también el mismo campo de una pantalla oculta.
 */
function field(page: Page, label: string) {
  return page.getByRole("textbox", { name: label, exact: true });
}

/**
 * Texto visible de la pantalla actual. Next.js conserva ocultas (no visibles) las pantallas
 * anteriores, y en el build de producción el mismo texto puede seguir ahí: p. ej. «Cliente: …»
 * en la tarjeta de la búsqueda y en el alta de la orden, o un error de un formulario anterior.
 */
function visibleText(page: Page, text: string | RegExp, options?: { exact?: boolean }) {
  return page.getByText(text, options).filter({ visible: true });
}

function linesRegion(page: Page) {
  return page.getByRole("region", { name: "Líneas" });
}

/** Línea de la orden por su descripción. */
function lineItem(page: Page, description: string) {
  return linesRegion(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(description, { exact: true }) });
}

test("abre una orden desde la ficha del vehículo, avisa si los kilómetros bajan y calcula base, IVA y total", async ({
  page,
}) => {
  const [customerId] = await seedCustomers(user, [{ name: "Ana García", phone: "612345678" }]);
  const [vehicleId] = await seedVehicles(user, [
    {
      customer_id: customerId,
      plate: "1234BCD",
      make: "Seat",
      model: "Ibiza",
      last_mileage_km: 120000,
    },
  ]);
  await setHourlyRate(user, 4500);
  await loginThroughUi(page, user);
  await page.goto(`/vehicles/${vehicleId}`);

  const history = page.getByRole("region", { name: "Historial de órdenes" });
  await expect(
    history.getByText("Este vehículo aún no tiene órdenes de reparación."),
  ).toBeVisible();
  await history.getByRole("link", { name: "Nueva orden" }).click();

  await expect(page.getByRole("heading", { name: "Nueva orden", level: 1 })).toBeVisible();
  await expect(visibleText(page, "Cliente: Ana García")).toBeVisible();
  await expect(visibleText(page, /Último registrado: 120\.000 km\./)).toBeVisible();
  const description = field(page, "Avería o trabajo a realizar");
  const mileage = field(page, "Kilómetros");
  const confirm = page.getByRole("checkbox", { name: /Confirmo que los kilómetros son correctos/ });
  await expect(confirm).toHaveCount(0);

  // Sin datos: errores junto a cada campo.
  await submitForm(page, "Crear orden");
  await expect(visibleText(page, "Describe la avería o el trabajo a realizar.")).toBeVisible();
  await expect(visibleText(page, "Escribe los kilómetros del vehículo.")).toBeVisible();
  await expect(mileage).toHaveAttribute("aria-invalid", "true");

  // Kilómetros con decimales.
  await description.fill("Ruido al frenar");
  await mileage.fill("119,5");
  await submitForm(page, "Crear orden");
  await expect(
    visibleText(page, "Escribe los kilómetros como un número entero, sin decimales."),
  ).toBeVisible();

  // Menos kilómetros que los últimos registrados: aviso y casilla de confirmación.
  await mileage.fill("119.000");
  await submitForm(page, "Crear orden");
  await expect(
    visibleText(
      page,
      "Son menos que el último kilometraje registrado (120.000 km). Si es correcto (cambio de cuadro, error de lectura), marca la casilla para confirmarlo.",
    ),
  ).toBeVisible();
  await expect(confirm).toBeVisible();
  await expect(confirm).not.toBeChecked();
  await expect(description).toHaveValue("Ruido al frenar");
  await expect(mileage).toHaveValue("119.000");

  // Sin marcar la casilla tampoco se guarda.
  await submitForm(page, "Crear orden");
  await expect(visibleText(page, /^Son menos que el último kilometraje registrado/)).toBeVisible();
  await expect(page).toHaveURL(`/vehicles/${vehicleId}/work-orders/new`);

  // Con la casilla marcada se crea la orden presupuestada, con su número del año.
  await confirm.check();
  await submitForm(page, "Crear orden");
  const code = `OR-${madridYear()}-0001`;
  await expect(page.getByRole("heading", { name: code, level: 1 })).toBeVisible({
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expect(page).toHaveURL(/\/work-orders\/[0-9a-f-]{36}$/);
  const orderUrl = page.url();
  const data = page.getByRole("region", { name: "Datos de la orden" });
  await expect(visibleText(page, "Presupuestada", { exact: true })).toBeVisible();
  await expect(data.getByText("119.000 km")).toBeVisible();
  await expect(
    data.getByText("Confirmado aunque eran menos que los últimos registrados."),
  ).toBeVisible();
  await expect(data.getByText("Ruido al frenar")).toBeVisible();
  await expect(data.getByRole("link", { name: "1234BCD" })).toBeVisible();
  await expect(data.getByRole("link", { name: "Ana García" })).toBeVisible();
  await expect(
    linesRegion(page).getByText(
      "Esta orden aún no tiene líneas. Añade la mano de obra y los recambios.",
    ),
  ).toBeVisible();
  await expectTotals(page, "0,00", "0,00", "0,00");

  // Mano de obra: el precio por hora del taller viene puesto; las horas se validan.
  await linesRegion(page).getByRole("link", { name: "Añadir mano de obra" }).click();
  await expect(page.getByRole("heading", { name: "Añadir mano de obra", level: 1 })).toBeVisible();
  const lineDescription = field(page, "Trabajo");
  const hours = field(page, "Horas");
  const hourPrice = field(page, "Precio por hora, sin IVA");
  await expect(hourPrice).toHaveValue("45,00");

  await submitForm(page, "Añadir línea");
  await expect(visibleText(page, "Escribe la descripción.")).toBeVisible();
  await expect(visibleText(page, "Escribe las horas.")).toBeVisible();

  await lineDescription.fill("Cambio de pastillas");
  for (const [value, message] of [
    ["0,125", "Las horas admiten como mucho 2 decimales (por ejemplo 1,25)."],
    ["0", "Las horas tienen que ser más que cero."],
    ["-1", "Las horas tienen que ser más que cero."],
    ["una", "Escribe las horas como un número, por ejemplo 1,5."],
  ] as const) {
    await hours.fill(value);
    await submitForm(page, "Añadir línea");
    await expect(visibleText(page, message, { exact: true })).toBeVisible();
    await expect(hours).toHaveAttribute("aria-invalid", "true");
    await expect(hours).toHaveValue(value);
  }
  await hourPrice.fill("45,555");
  await submitForm(page, "Añadir línea");
  await expect(visibleText(page, "El precio admite como mucho 2 decimales.")).toBeVisible();

  await hours.fill("1,25");
  await hourPrice.fill("45");
  await submitForm(page, "Añadir línea");
  await expect(page).toHaveURL(orderUrl, { timeout: SERVER_ACTION_TIMEOUT });
  // 1,25 h × 45,00 € = 56,25 €
  const pads = lineItem(page, "Cambio de pastillas");
  await expect(pads.getByText("Mano de obra")).toBeVisible();
  await expect(pads.getByText(/^1,25 h × 45,00\s€$/)).toBeVisible();
  await expect(pads.getByTestId("line-amount")).toHaveText(euros("56,25"));
  await expectTotals(page, "56,25", "11,81", "68,06");

  // Recambio con referencia y cantidad con punto decimal.
  await linesRegion(page).getByRole("link", { name: "Añadir recambio" }).click();
  await expect(page.getByRole("heading", { name: "Añadir recambio", level: 1 })).toBeVisible();
  const unitPrice = field(page, "Precio por unidad, sin IVA");
  await expect(unitPrice).toHaveValue("");
  await field(page, "Recambio").fill("Aceite 5W30");
  await field(page, "Referencia (opcional)").fill("ACE-5W30");
  await field(page, "Cantidad").fill("4.5");
  await unitPrice.fill("12,9");
  await submitForm(page, "Añadir línea");
  await expect(page).toHaveURL(orderUrl, { timeout: SERVER_ACTION_TIMEOUT });
  // 4,5 × 12,90 € = 58,05 €
  const oil = lineItem(page, "Aceite 5W30");
  await expect(oil.getByText("Recambio", { exact: true })).toBeVisible();
  await expect(oil.getByText("Ref.: ACE-5W30")).toBeVisible();
  await expect(oil.getByText(/^4,5 × 12,90\s€$/)).toBeVisible();
  await expect(oil.getByTestId("line-amount")).toHaveText(euros("58,05"));

  // Otra mano de obra con un precio distinto al del taller.
  await linesRegion(page).getByRole("link", { name: "Añadir mano de obra" }).click();
  await field(page, "Trabajo").fill("Diagnosis");
  await field(page, "Horas").fill("0,5");
  await field(page, "Precio por hora, sin IVA").fill("30");
  await submitForm(page, "Añadir línea");
  await expect(page).toHaveURL(orderUrl, { timeout: SERVER_ACTION_TIMEOUT });
  await expect(lineItem(page, "Diagnosis").getByTestId("line-amount")).toHaveText(euros("15,00"));
  // Base 56,25 + 58,05 + 15,00 = 129,30 €; IVA 27,153 € → 27,15 €; total 156,45 €.
  await expectTotals(page, "129,30", "27,15", "156,45");

  // Editar una línea: se redondea al céntimo a partir del valor exacto.
  await lineItem(page, "Diagnosis").getByRole("link", { name: "Editar línea: Diagnosis" }).click();
  await expect(page.getByRole("heading", { name: "Editar línea", level: 1 })).toBeVisible();
  await expect(field(page, "Horas")).toHaveValue("0,5");
  await expect(field(page, "Precio por hora, sin IVA")).toHaveValue("30,00");
  await field(page, "Horas").fill("");
  await submitForm(page, "Guardar cambios");
  await expect(visibleText(page, "Escribe las horas.")).toBeVisible();
  await field(page, "Horas").fill("0,75");
  await field(page, "Precio por hora, sin IVA").fill("33,33");
  await submitForm(page, "Guardar cambios");
  await expect(page).toHaveURL(orderUrl, { timeout: SERVER_ACTION_TIMEOUT });
  // 0,75 h × 33,33 € = 24,9975 € → 25,00 €
  await expect(lineItem(page, "Diagnosis").getByTestId("line-amount")).toHaveText(euros("25,00"));
  // Base 139,30 €; IVA 29,253 € → 29,25 €; total 168,55 €.
  await expectTotals(page, "139,30", "29,25", "168,55");

  // Borrar una línea.
  await lineItem(page, "Aceite 5W30")
    .getByRole("link", { name: "Editar línea: Aceite 5W30" })
    .click();
  await expect(field(page, "Referencia (opcional)")).toHaveValue("ACE-5W30");
  await expect(field(page, "Cantidad")).toHaveValue("4,5");
  await submitForm(page, "Borrar línea");
  await expect(page).toHaveURL(orderUrl, { timeout: SERVER_ACTION_TIMEOUT });
  await expect(lineItem(page, "Aceite 5W30")).toHaveCount(0);
  await expect(linesRegion(page).getByRole("listitem")).toHaveCount(2);
  // Base 81,25 €; IVA 17,0625 € → 17,06 €; total 98,31 €.
  await expectTotals(page, "81,25", "17,06", "98,31");

  // La lista de órdenes muestra número, matrícula, cliente, estado y total.
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Órdenes" })
    .click();
  await expect(page).toHaveURL("/work-orders");
  const list = page.getByRole("region", { name: "Lista de órdenes" });
  await expect(list.getByText("1 orden")).toBeVisible();
  const visibleOrder = list.getByRole("link", { name: new RegExp(code) }).filter({ visible: true });
  await expect(visibleOrder).toBeVisible();
  for (const text of ["1234BCD", /Ana García/, "Presupuestada", /98,31\s€/]) {
    await expect(list.getByText(text).filter({ visible: true }).first()).toBeVisible();
  }

  // La ficha del vehículo tiene el kilometraje nuevo y la orden en su historial.
  await page.goto(`/vehicles/${vehicleId}`);
  await expect(
    page.getByRole("region", { name: "Datos del vehículo" }).getByText("119.000 km"),
  ).toBeVisible();
  const historyOrder = history.getByRole("link", { name: new RegExp(code) });
  await expect(historyOrder).toBeVisible();
  await expect(historyOrder).toContainText("Presupuestada");
  await expect(historyOrder.getByText(/^Total: 98,31\s€$/)).toBeVisible();
  await historyOrder.click();
  await expect(page).toHaveURL(orderUrl);
});

test("abre una orden desde «Órdenes» buscando el vehículo por matrícula", async ({ page }) => {
  const [anaId, luisId] = await seedCustomers(user, [
    { name: "Ana García", phone: "612345678" },
    { name: "Luis Pérez", phone: "912000111" },
  ]);
  await seedVehicles(user, [
    { customer_id: anaId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
    { customer_id: luisId, plate: "9934BCF", make: "Ford", model: "Focus", last_mileage_km: 50000 },
    { customer_id: luisId, plate: "M5678AB", make: "Renault", model: "Clio" },
  ]);
  await loginThroughUi(page, user);
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Órdenes" })
    .click();
  await expect(page).toHaveURL("/work-orders");
  await expect(visibleText(page, "Aún no tienes órdenes de reparación.")).toBeVisible();

  await page.getByRole("link", { name: "Nueva orden" }).click();
  await expect(page).toHaveURL("/work-orders/new");
  await expect(page.getByRole("heading", { name: "Nueva orden", level: 1 })).toBeVisible();
  // Se espera a que la página termine de cargar (sin «Buscando vehículos…» pendiente).
  await expect(page.getByRole("status")).toHaveCount(0);
  const searchBox = page.getByRole("searchbox", { name: "Matrícula del vehículo" });

  // Sin resultados.
  await searchBox.fill("zz");
  await searchBox.press("Enter");
  await expect(page).toHaveURL("/work-orders/new?q=zz");
  await expect(
    visibleText(page, "No hay vehículos con una matrícula que contenga «zz»."),
  ).toBeVisible();

  // Parcial, en minúsculas y con guion: dos vehículos.
  await searchBox.fill("34-b");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/work-orders/new?q=34-b");
  const results = page.getByRole("region", { name: "Vehículos encontrados" });
  await expect(results.getByText(/^2 vehículos para «34-b»/)).toBeVisible();
  await expect(results.getByRole("link", { name: /M5678AB/ })).toHaveCount(0);
  await results.getByRole("link", { name: /9934BCF/ }).click();

  await expect(page.getByRole("heading", { name: "Nueva orden", level: 1 })).toBeVisible();
  await expect(visibleText(page, "Cliente: Luis Pérez")).toBeVisible();
  await field(page, "Avería o trabajo a realizar").fill("Revisión de los 50.000");
  await field(page, "Kilómetros").fill("50 120");
  await submitForm(page, "Crear orden");
  const year = madridYear();
  await expect(page.getByRole("heading", { name: `OR-${year}-0001`, level: 1 })).toBeVisible({
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expect(visibleText(page, "50.120 km")).toBeVisible();

  // Sin precio por hora en el taller, la mano de obra empieza sin precio.
  await linesRegion(page).getByRole("link", { name: "Añadir mano de obra" }).click();
  await expect(field(page, "Precio por hora, sin IVA")).toHaveValue("");
  await expect(
    visibleText(page, "En euros. Puedes fijar un precio por hora en Ajustes del taller."),
  ).toBeVisible();

  // Segunda orden, con la matrícula completa: el número sigue.
  await page.goto("/work-orders/new?q=1234bcd");
  await page
    .getByRole("region", { name: "Vehículos encontrados" })
    .getByRole("link", { name: /1234BCD/ })
    .click();
  await field(page, "Avería o trabajo a realizar").fill("No arranca");
  await field(page, "Kilómetros").fill("0");
  await submitForm(page, "Crear orden");
  await expect(page.getByRole("heading", { name: `OR-${year}-0002`, level: 1 })).toBeVisible({
    timeout: SERVER_ACTION_TIMEOUT,
  });

  // La lista muestra la más reciente primero.
  await page.goto("/work-orders");
  const list = page.getByRole("region", { name: "Lista de órdenes" });
  await expect(list.getByText("2 órdenes")).toBeVisible();
  const codes = list.getByText(/^OR-\d{4}-\d{4}$/).filter({ visible: true });
  await expect(codes).toHaveText([`OR-${year}-0002`, `OR-${year}-0001`]);
});

test("ajustes del taller: el precio por hora se guarda y se propone en la mano de obra", async ({
  page,
}) => {
  const [customerId] = await seedCustomers(user, [{ name: "Ana García", phone: "612345678" }]);
  const [vehicleId] = await seedVehicles(user, [
    { customer_id: customerId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
  ]);
  const [orderId] = await seedWorkOrders(user, [{ vehicleId, mileageKm: 1000 }]);
  await loginThroughUi(page, user);

  const summary = page.getByRole("region", { name: "Mi taller" });
  const panelRate = summary
    .locator("div")
    .filter({ has: page.getByRole("term").filter({ hasText: "Precio por hora (sin IVA)" }) })
    .getByRole("definition");
  await expect(panelRate).toHaveText("Sin indicar");
  await summary.getByRole("link", { name: "Ajustes del taller" }).click();
  await expect(page).toHaveURL("/settings");
  await expect(page.getByRole("heading", { name: "Ajustes del taller", level: 1 })).toBeVisible();

  const rate = field(page, "Precio por hora, sin IVA (opcional)");
  await expect(rate).toHaveValue("");

  for (const [value, message] of [
    ["-5", "El precio no puede ser negativo."],
    ["45,555", "El precio admite como mucho 2 decimales."],
    ["cuarenta", "Escribe el precio en euros, por ejemplo 12,50."],
  ] as const) {
    await rate.fill(value);
    await submitForm(page, "Guardar ajustes");
    await expect(visibleText(page, message, { exact: true })).toBeVisible();
    await expect(rate).toHaveAttribute("aria-invalid", "true");
    await expect(rate).toHaveValue(value);
  }

  await rate.fill("42,5");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  await expect(rate).toHaveValue("42,50");
  await expect(rate).toHaveAttribute("aria-invalid", "false");

  // Se ve en el panel y se propone al añadir mano de obra (y se puede cambiar).
  await page.goto("/");
  await expect(panelRate).toHaveText(euros("42,50"));
  await page.goto(`/work-orders/${orderId}/lines/new?kind=labour`);
  const hourPrice = field(page, "Precio por hora, sin IVA");
  await expect(hourPrice).toHaveValue("42,50");
  await expect(
    visibleText(
      page,
      "En euros. Es el precio por hora del taller; puedes cambiarlo para esta línea.",
    ),
  ).toBeVisible();
  await field(page, "Trabajo").fill("Revisión");
  await field(page, "Horas").fill("2");
  await hourPrice.fill("40");
  await submitForm(page, "Añadir línea");
  await expect(lineItem(page, "Revisión").getByTestId("line-amount")).toHaveText(euros("80,00"), {
    timeout: SERVER_ACTION_TIMEOUT,
  });

  // El cambio en la línea no toca el precio del taller; y se puede dejar sin precio.
  await page.goto("/settings");
  await expect(rate).toHaveValue("42,50");
  await rate.fill("");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  await expect(rate).toHaveValue("");
  await page.goto("/");
  await expect(panelRate).toHaveText("Sin indicar");
});

test("una orden o una línea de otro taller muestra «no encontrada»", async ({ page }) => {
  const other = await createTestUser();
  try {
    const [foreignCustomerId] = await seedCustomers(other, [{ name: "Ajeno", phone: "612345678" }]);
    const [foreignVehicleId] = await seedVehicles(other, [
      { customer_id: foreignCustomerId, plate: "9999ZZZ", make: "Opel", model: "Corsa" },
    ]);
    const [foreignOrderId] = await seedWorkOrders(other, [
      {
        vehicleId: foreignVehicleId,
        description: "Orden ajena",
        mileageKm: 1000,
        lines: [
          {
            kind: "labour",
            description: "Línea ajena",
            quantity_hundredths: 100,
            unit_price_cents: 4000,
          },
        ],
      },
    ]);
    const [ownCustomerId] = await seedCustomers(user, [{ name: "Propio", phone: "612345679" }]);
    const [ownVehicleId] = await seedVehicles(user, [
      { customer_id: ownCustomerId, plate: "1111AAA", make: "Seat", model: "Ibiza" },
    ]);
    const [ownOrderId] = await seedWorkOrders(user, [{ vehicleId: ownVehicleId, mileageKm: 10 }]);
    await loginThroughUi(page, user);

    for (const path of [
      `/work-orders/${foreignOrderId}`,
      `/work-orders/${foreignOrderId}/lines/new?kind=labour`,
      "/work-orders/no-es-un-id",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Orden no encontrada" })).toBeVisible();
      await expect(page.getByText("Orden ajena")).toHaveCount(0);
    }

    // No se puede abrir una orden para un vehículo de otro taller.
    await page.goto(`/vehicles/${foreignVehicleId}/work-orders/new`);
    await expect(page.getByRole("heading", { name: "Vehículo no encontrado" })).toBeVisible();

    // Una línea ajena no se puede editar, ni colgándola de una orden propia.
    const client = await signedInClient(other);
    const { data: foreignLine } = await client.from("work_order_lines").select("id").single();
    for (const orderId of [foreignOrderId, ownOrderId]) {
      await page.goto(`/work-orders/${orderId}/lines/${foreignLine?.id}/edit`);
      await expect(page.getByRole("heading", { name: "Línea no encontrada" })).toBeVisible();
      await expect(page.getByText("Línea ajena")).toHaveCount(0);
    }

    // Un tipo de línea desconocido no muestra el formulario.
    await page.goto(`/work-orders/${ownOrderId}/lines/new?kind=otro`);
    await expect(page.getByRole("heading", { name: "Tipo de línea no válido" })).toBeVisible();

    // Ni la lista ni la búsqueda de vehículos muestran nada del otro taller.
    await page.goto("/work-orders");
    await expect(
      page.getByRole("region", { name: "Lista de órdenes" }).getByText("1 orden"),
    ).toBeVisible();
    await page.goto("/work-orders/new?q=9999");
    await expect(
      visibleText(page, "No hay vehículos con una matrícula que contenga «9999»."),
    ).toBeVisible();
  } finally {
    await deleteTestUser(other);
  }
});

test("las pantallas de órdenes y ajustes caben en 360 px y sus controles miden al menos 44 px", async ({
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
      last_mileage_km: 9_000_000,
    },
  ]);
  await setHourlyRate(user, 99_999_999);
  const [orderId] = await seedWorkOrders(user, [
    {
      vehicleId,
      description: "Avería ".repeat(280).trim(),
      mileageKm: 9_999_999,
      lines: [
        {
          kind: "part",
          description: "Recambio con una descripción muy larga ".repeat(5).trim(),
          reference: "REF-".repeat(15),
          quantity_hundredths: 999_999,
          unit_price_cents: 99_999_999,
        },
        {
          kind: "labour",
          description: "Mano de obra",
          quantity_hundredths: 125,
          unit_price_cents: 4500,
        },
      ],
    },
  ]);
  const client = await signedInClient(user);
  const { data: line } = await client
    .from("work_order_lines")
    .select("id")
    .eq("kind", "labour")
    .single();
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);

  async function expectFitsAndTouchable(path: string) {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);

    const controls = page
      .getByRole("main")
      .locator("a:visible, button:visible, input:visible:not([type=checkbox]), textarea:visible");
    for (const control of await controls.all()) {
      const box = await control.boundingBox();
      expect(box?.height, `${path}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
      expect(box?.width, `${path}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
    }
    // Las casillas se marcan tocando su etiqueta, que ocupa al menos 44 px de alto.
    const checkboxLabels = page
      .getByRole("main")
      .locator("label:has(input[type=checkbox]):visible");
    for (const label of await checkboxLabels.all()) {
      const box = await label.boundingBox();
      expect(box?.height, `${path}: casilla`).toBeGreaterThanOrEqual(44);
      expect(box?.width, `${path}: casilla`).toBeGreaterThanOrEqual(44);
    }
  }

  for (const path of [
    "/",
    "/settings",
    "/work-orders",
    "/work-orders/new",
    "/work-orders/new?q=abc",
    "/work-orders/new?q=zzz",
    `/vehicles/${vehicleId}`,
    `/vehicles/${vehicleId}/work-orders/new`,
    `/work-orders/${orderId}`,
    `/work-orders/${orderId}/lines/new?kind=labour`,
    `/work-orders/${orderId}/lines/new?kind=part`,
    `/work-orders/${orderId}/lines/${line?.id}/edit`,
  ]) {
    await page.goto(path);
    await expectFitsAndTouchable(path);
  }

  // El aviso de kilómetros, con su casilla, también cabe.
  await page.goto(`/vehicles/${vehicleId}/work-orders/new`);
  await field(page, "Avería o trabajo a realizar").fill("Revisión");
  await field(page, "Kilómetros").fill("1");
  await submitForm(page, "Crear orden");
  await expect(page.getByRole("checkbox")).toBeVisible();
  await expectFitsAndTouchable("aviso de kilómetros");
});

test("lo escrito en un cuadro de búsqueda mientras la página carga no se pierde", async ({
  page,
}) => {
  await seedCustomers(user, []);
  await loginThroughUi(page, user);

  for (const [path, label] of [
    ["/work-orders/new", "Matrícula del vehículo"],
    ["/vehicles", "Buscar por matrícula"],
    ["/customers", "Buscar por nombre o teléfono"],
  ] as const) {
    // Se escribe en cuanto aparece el cuadro, sin esperar a que llegue el resto de la página.
    await page.goto(path, { waitUntil: "commit" });
    const searchBox = page.getByRole("searchbox", { name: label });
    await searchBox.fill("abc");
    const typedInto = await searchBox.elementHandle();

    // Cuando termina de cargar, es el mismo cuadro y conserva lo escrito.
    await page.waitForLoadState("load");
    await expect(page.getByRole("status")).toHaveCount(0);
    expect(await typedInto?.evaluate((input) => input.isConnected), path).toBe(true);
    await expect(searchBox, path).toHaveValue("abc");
  }
});
