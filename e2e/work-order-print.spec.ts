import type { Locator, Page } from "@playwright/test";
import { euros, expect, madridYear, test } from "./support/test";
import {
  adminClient,
  createTestUser,
  deleteTestUser,
  loginThroughUi,
  signedInClient,
  type TestUser,
} from "./support/users";
import {
  moveWorkOrderTo,
  seedCustomers,
  seedVehicles,
  seedWorkOrders,
  type SeedWorkOrderLine,
  updateWorkshop,
} from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller y sus datos).
  await page.close();
  await deleteTestUser(user);
});

const VALIDITY = "Válido 30 días desde la fecha del presupuesto";

/** Fecha de hoy en hora de España, igual que la muestra el documento. */
function madridToday(): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  }).format(new Date());
}

const LINES: SeedWorkOrderLine[] = [
  {
    kind: "labour",
    description: "Cambio de pastillas",
    quantity_hundredths: 125,
    unit_price_cents: 4500,
  },
  {
    kind: "part",
    description: "Filtro de aceite",
    reference: "OC-123",
    quantity_hundredths: 200,
    unit_price_cents: 1250,
  },
];

/** Abre una orden (presupuestada) para Ana García y su Seat Ibiza, y devuelve su id. */
async function seedOrder(
  owner: TestUser,
  lines: SeedWorkOrderLine[],
  customerTaxId: string | null = "12345678Z",
): Promise<string> {
  const [customerId] = await seedCustomers(owner, [
    { name: "Ana García", phone: "612345678", tax_id: customerTaxId },
  ]);
  const [vehicleId] = await seedVehicles(owner, [
    { customer_id: customerId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
  ]);
  const [orderId] = await seedWorkOrders(owner, [
    { vehicleId, description: "Ruido al frenar", mileageKm: 120500, lines },
  ]);
  if (!orderId) {
    throw new Error("No se ha creado la orden de prueba.");
  }
  return orderId;
}

/** Valor de un dato del documento por su etiqueta («Teléfono:», «NIF:»...), dentro de `scope`. */
function dataValue(scope: Locator, label: string) {
  return scope
    .getByRole("term")
    .filter({ hasText: new RegExp(`^${label}:$`) })
    .locator("xpath=following-sibling::dd[1]");
}

async function expectTotals(page: Page, base: string, vat: string, total: string) {
  const totals = page.getByRole("region", { name: "Totales" });
  await expect(totals.getByRole("term")).toHaveText(["Base imponible", "IVA (21 %)", "Total"]);
  await expect(totals.getByRole("definition")).toHaveText([euros(base), euros(vat), euros(total)]);
}

/** Sustituye `window.print` para contar las llamadas sin abrir el diálogo del navegador. */
async function stubPrint(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as Window & { printCalls?: number };
    target.printCalls = 0;
    window.print = () => {
      target.printCalls = (target.printCalls ?? 0) + 1;
    };
  });
}

function printCalls(page: Page): Promise<number> {
  return page.evaluate(() => (window as Window & { printCalls?: number }).printCalls ?? 0);
}

test("una orden presupuestada se imprime como presupuesto, con validez, datos, líneas y totales", async ({
  page,
}) => {
  const orderId = await seedOrder(user, LINES);
  await updateWorkshop(user, {
    name: "Talleres Pérez",
    tax_id: "B12345674",
    address: "Calle Mayor 1, 46001 Valencia",
    phone: "961234567",
    email: "taller@example.com",
  });
  await loginThroughUi(page, user);
  await page.goto(`/work-orders/${orderId}`);

  // Desde la ficha se llega a la vista de impresión.
  await page.getByRole("link", { name: "Imprimir / Guardar PDF" }).click();
  await expect(page).toHaveURL(`/work-orders/${orderId}/print`);

  const document = page.getByRole("article", { name: "Presupuesto" });
  await expect(page.getByRole("heading", { name: "Presupuesto", level: 1 })).toBeVisible();
  await expect(page.getByText(VALIDITY, { exact: true })).toBeVisible();

  // Taller.
  const workshop = document.getByRole("region", { name: "Datos del taller" });
  await expect(workshop.getByText("Talleres Pérez", { exact: true })).toBeVisible();
  await expect(dataValue(workshop, "CIF")).toHaveText("B12345674");
  await expect(dataValue(workshop, "Dirección")).toHaveText("Calle Mayor 1, 46001 Valencia");
  await expect(dataValue(workshop, "Teléfono")).toHaveText("961 234 567");
  await expect(dataValue(workshop, "Email")).toHaveText("taller@example.com");

  // Número y fecha.
  await expect(dataValue(document, "Número")).toHaveText(`OR-${madridYear()}-0001`);
  await expect(dataValue(document, "Fecha del presupuesto")).toHaveText(madridToday());
  // El presupuesto solo lleva la fecha del presupuesto, y no lleva marca.
  await expect(document.getByText("Fecha de entrada en taller")).toHaveCount(0);
  await expect(page.getByTestId("document-mark")).toHaveCount(0);

  // Cliente y vehículo.
  const customer = document.getByRole("region", { name: "Cliente" });
  await expect(dataValue(customer, "Nombre")).toHaveText("Ana García");
  await expect(dataValue(customer, "NIF")).toHaveText("12345678Z");
  await expect(dataValue(customer, "Teléfono")).toHaveText("612 345 678");
  const vehicle = document.getByRole("region", { name: "Vehículo" });
  await expect(dataValue(vehicle, "Matrícula")).toHaveText("1234BCD");
  await expect(dataValue(vehicle, "Marca y modelo")).toHaveText("Seat Ibiza");
  await expect(dataValue(vehicle, "Kilómetros")).toHaveText("120.500 km");
  await expect(
    document
      .getByRole("region", { name: "Avería o trabajo a realizar" })
      .getByText("Ruido al frenar"),
  ).toBeVisible();

  // Líneas (se insertan a la vez, así que se buscan por su descripción). En pantallas
  // estrechas, el tipo, la referencia, la cantidad y el precio van bajo la descripción.
  const rows = document.getByTestId("document-line");
  await expect(rows).toHaveCount(2);
  const labourRow = rows.filter({ hasText: "Cambio de pastillas" });
  const partRow = rows.filter({ hasText: "Filtro de aceite" });
  for (const [row, texts] of [
    [labourRow, ["Mano de obra", "Cambio de pastillas", "1,25 h", /45,00\s€/, /56,25\s€/]],
    [partRow, ["Recambio", "Filtro de aceite", "OC-123", /12,50\s€/, /25,00\s€/]],
  ] as const) {
    for (const text of texts) {
      await expect(row).toContainText(text, { useInnerText: true });
    }
  }
  await expectTotals(page, "81,25", "17,06", "98,31");

  // El botón abre el diálogo de impresión del navegador y mide al menos 44 × 44 px.
  const printButton = page.getByRole("button", { name: "Imprimir / Guardar PDF" });
  await expect(printButton).toBeVisible();
  const box = await printButton.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeGreaterThanOrEqual(44);
  await stubPrint(page);
  await printButton.click();
  await expect.poll(() => printCalls(page)).toBe(1);

  // Al imprimir: sin cabecera, navegación, botones ni enlaces de la app; el documento, entero.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();
  await expect(printButton).toBeHidden();
  await expect(page.getByRole("link", { name: "Volver a la orden" })).toBeHidden();
  await expect(page.locator("a:visible, button:visible")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Presupuesto", level: 1 })).toBeVisible();
  await expect(page.getByText(VALIDITY, { exact: true })).toBeVisible();
  // En papel caben todas las columnas de la tabla.
  for (const column of [
    "Tipo",
    "Descripción",
    "Referencia",
    "Cantidad / horas",
    "Precio unitario",
    "Importe sin IVA",
  ]) {
    await expect(document.getByRole("columnheader", { name: column, exact: true })).toBeVisible();
  }
  // Cada línea, con su tipo, descripción, referencia, cantidad u horas, precio e importe.
  await expect(labourRow.getByRole("cell")).toHaveText(
    ["Mano de obra", "Cambio de pastillas", "", "1,25 h", euros("45,00"), euros("56,25")],
    { useInnerText: true },
  );
  await expect(partRow.getByRole("cell")).toHaveText(
    ["Recambio", "Filtro de aceite", "OC-123", "2", euros("12,50"), euros("25,00")],
    { useInnerText: true },
  );
  await expectTotals(page, "81,25", "17,06", "98,31");

  // De vuelta a la pantalla, se ve de nuevo la navegación.
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
});

test("una orden rechazada sale como presupuesto marcado «Rechazado» y sin validez", async ({
  page,
}) => {
  const orderId = await seedOrder(user, LINES);
  const client = await signedInClient(user);
  await moveWorkOrderTo(client, orderId, "rejected");
  await loginThroughUi(page, user);

  await page.goto(`/work-orders/${orderId}/print`);
  const document = page.getByRole("article", { name: "Presupuesto" });
  await expect(page.getByRole("heading", { name: "Presupuesto", level: 1 })).toBeVisible();
  const mark = document.getByTestId("document-mark");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveText("Rechazado");
  await expect(page.getByText(VALIDITY)).toHaveCount(0);
  await expect(dataValue(document, "Fecha del presupuesto")).toHaveText(madridToday());
  await expect(document.getByText("Fecha de entrada en taller")).toHaveCount(0);
  await expectTotals(page, "81,25", "17,06", "98,31");

  // La marca también sale al imprimir.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();
  await expect(mark).toBeVisible();
  await expect(mark).toHaveText("Rechazado");
  await expect(page.getByText(VALIDITY)).toHaveCount(0);
});

test("una orden en taller sin líneas se imprime como orden de reparación, sin validez y con totales a cero", async ({
  page,
}) => {
  const orderId = await seedOrder(user, [], null);
  const client = await signedInClient(user);
  await moveWorkOrderTo(client, orderId, "in_progress");
  // La entrada en taller, en otro día (y cerca de medianoche, para comprobar la hora de España).
  const entry = await adminClient()
    .from("work_order_status_changes")
    .update({ changed_at: "2026-12-31T23:30:00Z" })
    .eq("work_order_id", orderId)
    .eq("status", "in_progress")
    .select("id");
  expect(entry.error).toBeNull();
  expect(entry.data).toHaveLength(1);
  await loginThroughUi(page, user);
  await page.goto(`/work-orders/${orderId}`);
  await page.getByRole("link", { name: "Imprimir / Guardar PDF" }).click();
  await expect(page).toHaveURL(`/work-orders/${orderId}/print`);

  const document = page.getByRole("article", { name: "Orden de reparación" });
  await expect(page.getByRole("heading", { name: "Orden de reparación", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Presupuesto" })).toHaveCount(0);
  await expect(page.getByText(VALIDITY)).toHaveCount(0);

  // El taller sin datos de contacto: solo su nombre (sin etiquetas vacías).
  const workshop = document.getByRole("region", { name: "Datos del taller" });
  await expect(workshop.getByText("Mi taller", { exact: true })).toBeVisible();
  await expect(workshop.getByRole("term")).toHaveCount(0);

  // El cliente sin NIF no muestra la etiqueta.
  const customer = document.getByRole("region", { name: "Cliente" });
  await expect(customer.getByRole("term")).toHaveText(["Nombre:", "Teléfono:"]);
  await expect(dataValue(document, "Número")).toHaveText(`OR-${madridYear()}-0001`);
  await expect(dataValue(document, "Kilómetros")).toHaveText("120.500 km");

  // Las dos fechas: la del presupuesto (alta) y la de entrada en taller (historial).
  await expect(dataValue(document, "Fecha del presupuesto")).toHaveText(madridToday());
  await expect(dataValue(document, "Fecha de entrada en taller")).toHaveText("1 de enero de 2027");
  await expect(page.getByTestId("document-mark")).toHaveCount(0);

  await expect(document.getByText("Sin líneas", { exact: true })).toBeVisible();
  await expect(document.getByRole("table")).toHaveCount(0);
  await expectTotals(page, "0,00", "0,00", "0,00");

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();
  await expect(page.locator("a:visible, button:visible")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Orden de reparación", level: 1 })).toBeVisible();
});

test("una orden entregada también sale como orden de reparación", async ({ page }) => {
  const orderId = await seedOrder(user, LINES);
  const client = await signedInClient(user);
  await moveWorkOrderTo(client, orderId, "delivered");
  await loginThroughUi(page, user);

  await page.goto(`/work-orders/${orderId}/print`);
  await expect(page.getByRole("heading", { name: "Orden de reparación", level: 1 })).toBeVisible();
  await expect(page.getByText(VALIDITY)).toHaveCount(0);
  await expect(page.getByTestId("document-mark")).toHaveCount(0);
  const document = page.getByRole("article", { name: "Orden de reparación" });
  await expect(dataValue(document, "Fecha del presupuesto")).toHaveText(madridToday());
  await expect(dataValue(document, "Fecha de entrada en taller")).toHaveText(madridToday());
  await expectTotals(page, "81,25", "17,06", "98,31");
});

test("la orden de otro taller no se puede imprimir: «no encontrada»", async ({ page }) => {
  const other = await createTestUser();
  try {
    const foreignOrderId = await seedOrder(other, LINES);
    await updateWorkshop(other, { name: "Taller ajeno", address: "Calle Ajena 9" });
    await seedCustomers(user, []);
    await loginThroughUi(page, user);

    for (const path of [`/work-orders/${foreignOrderId}/print`, "/work-orders/no-es-un-id/print"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Orden no encontrada" })).toBeVisible();
      for (const foreign of ["Ana García", "Ruido al frenar", "Taller ajeno", "Calle Ajena 9"]) {
        await expect(page.getByText(foreign)).toHaveCount(0);
      }
      await expect(page.getByRole("heading", { name: "Presupuesto" })).toHaveCount(0);
    }
  } finally {
    await deleteTestUser(other);
  }
});
