import type { Page } from "@playwright/test";
import { expect, expectFitsAndTouchable, madridYear, test, visibleText } from "./support/test";
import {
  createTestUser,
  deleteTestUser,
  loginThroughUi,
  signedInClient,
  type TestUser,
} from "./support/users";
import {
  moveWorkOrderTo,
  type SeedWorkOrder,
  seedCustomers,
  seedVehicles,
  seedWorkOrders,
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

/** Número de orden tal como lo muestra la app: «OR-2026-0001». */
function code(number: number): string {
  return `OR-${madridYear()}-${String(number).padStart(4, "0")}`;
}

function section(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

function countLink(page: Page, label: string, count: string) {
  return section(page, "Órdenes por estado").getByRole("link", {
    name: `${label}: ${count}`,
    exact: true,
  });
}

/**
 * Taller con órdenes en varios estados (ninguna entregada):
 * 1 y 2 presupuestadas, 3 aceptada, 4 rechazada, 5 en taller y 6 lista.
 */
async function seedWorkshopWithOrders(owner: TestUser): Promise<string[]> {
  const [anaId, luisId] = await seedCustomers(owner, [
    { name: "Ana García", phone: "612345678" },
    { name: "Luis Pérez", phone: "698765432" },
  ]);
  const [ibizaId, corsaId, golfId] = await seedVehicles(owner, [
    { customer_id: anaId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
    { customer_id: luisId, plate: "5678FGH", make: "Opel", model: "Corsa" },
    { customer_id: anaId, plate: "9012JKL", make: "Volkswagen", model: "Golf" },
  ]);
  if (!ibizaId || !corsaId || !golfId) {
    throw new Error("No se han creado los vehículos de prueba.");
  }
  const orders: SeedWorkOrder[] = [
    {
      vehicleId: ibizaId,
      description: "Ruido al frenar",
      mileageKm: 1000,
      lines: [
        {
          kind: "labour",
          description: "Cambio de pastillas",
          quantity_hundredths: 100,
          unit_price_cents: 4000,
        },
      ],
    },
    { vehicleId: corsaId, description: "Revisión anual", mileageKm: 2000 },
    { vehicleId: golfId, description: "Cambio de aceite", mileageKm: 3000 },
    { vehicleId: corsaId, description: "Pintura del capó", mileageKm: 2100 },
    { vehicleId: golfId, description: "Ruido en la dirección al girar", mileageKm: 3100 },
    { vehicleId: ibizaId, description: "Cambio de neumáticos", mileageKm: 1100 },
  ];
  const ids = await seedWorkOrders(owner, orders);
  const client = await signedInClient(owner);
  const [, , approved, rejected, inProgress, ready] = ids;
  if (!approved || !rejected || !inProgress || !ready) {
    throw new Error("No se han creado las órdenes de prueba.");
  }
  await moveWorkOrderTo(client, approved, "approved");
  await moveWorkOrderTo(client, rejected, "rejected");
  await moveWorkOrderTo(client, inProgress, "in_progress");
  await moveWorkOrderTo(client, ready, "ready");
  return ids;
}

test("el panel muestra el recuento por estado y las listas de pendientes", async ({ page }) => {
  const ids = await seedWorkshopWithOrders(user);
  await loginThroughUi(page, user);
  await expect(page.getByRole("heading", { name: "Panel", level: 1 })).toBeVisible();

  // Recuento por estado, con los ceros, y cada uno enlaza al listado filtrado.
  const expectedCounts: Array<[string, string, string]> = [
    ["Presupuestada", "2 órdenes", "presupuestada"],
    ["Aceptada", "1 orden", "aceptada"],
    ["Rechazada", "1 orden", "rechazada"],
    ["En taller", "1 orden", "en-taller"],
    ["Lista", "1 orden", "lista"],
    ["Entregada", "0 órdenes", "entregada"],
  ];
  await expect(section(page, "Órdenes por estado").getByRole("link")).toHaveCount(6);
  for (const [label, count, filter] of expectedCounts) {
    await expect(countLink(page, label, count)).toHaveAttribute(
      "href",
      `/work-orders?estado=${filter}`,
    );
    await expect(countLink(page, label, count)).toContainText(count.split(" ")[0] ?? "");
  }

  // Presupuestos pendientes: las presupuestadas, las más antiguas primero.
  const quotes = section(page, "Presupuestos pendientes").getByRole("listitem");
  await expect(quotes).toHaveCount(2);
  await expect(quotes.nth(0)).toContainText(code(1));
  await expect(quotes.nth(0)).toContainText("1234BCD");
  await expect(quotes.nth(0)).toContainText("Cliente: Ana García");
  // 40,00 € de mano de obra + 21 % de IVA.
  await expect(quotes.nth(0)).toContainText(/Total: 48,40\s€/);
  await expect(quotes.nth(0)).toContainText(
    /Esperando desde el \d{1,2} de [a-z]+ de \d{4} \(hoy\)/,
  );
  await expect(quotes.nth(1)).toContainText(code(2));
  await expect(quotes.nth(1)).toContainText("5678FGH");
  await expect(quotes.nth(1)).toContainText("Cliente: Luis Pérez");
  await expect(quotes.nth(1)).toContainText(/Total: 0,00\s€/);
  await expect(quotes.nth(0).getByRole("link")).toHaveAttribute("href", `/work-orders/${ids[0]}`);

  // Coches en taller: número, matrícula, marca y modelo y avería.
  const inProgress = section(page, "Coches en taller").getByRole("listitem");
  await expect(inProgress).toHaveCount(1);
  await expect(inProgress).toContainText(code(5));
  await expect(inProgress).toContainText("9012JKL");
  await expect(inProgress).toContainText("Volkswagen Golf");
  await expect(inProgress).toContainText("Avería: Ruido en la dirección al girar");
  await expect(inProgress.getByRole("link")).toHaveAttribute("href", `/work-orders/${ids[4]}`);

  // Listos para entregar: con el teléfono del cliente para llamar con un toque.
  const ready = section(page, "Listos para entregar").getByRole("listitem");
  await expect(ready).toHaveCount(1);
  await expect(ready).toContainText(code(6));
  await expect(ready).toContainText("1234BCD");
  await expect(ready).toContainText("Cliente: Ana García");
  const call = ready.getByRole("link", { name: "Llamar a Ana García, 612 345 678", exact: true });
  await expect(call).toHaveAttribute("href", "tel:+34612345678");
  await expect(call).toHaveText("612 345 678");
  await expect(ready.getByRole("link", { name: new RegExp(code(6)) })).toHaveAttribute(
    "href",
    `/work-orders/${ids[5]}`,
  );

  // Con 10 o menos no hay «Ver todas».
  await expect(page.getByRole("link", { name: /^Ver todas/ })).toHaveCount(0);

  // Los datos del taller siguen en el panel, debajo.
  await expect(page.getByRole("link", { name: "Ajustes del taller" })).toBeVisible();

  // Cada fila lleva a la ficha de su orden.
  await inProgress.getByRole("link").click();
  await expect(page.getByRole("heading", { name: code(5), level: 1 })).toBeVisible();
});

test("el recuento lleva al listado de órdenes filtrado por estado", async ({ page }) => {
  await seedWorkshopWithOrders(user);
  await loginThroughUi(page, user);

  await countLink(page, "Presupuestada", "2 órdenes").click();
  await expect(page).toHaveURL("/work-orders?estado=presupuestada");
  await expect(page.getByRole("heading", { name: "Órdenes", level: 1 })).toBeVisible();
  await expect(visibleText(page, "2 órdenes en estado «Presupuestada»")).toBeVisible();
  const list = page.getByRole("region", { name: "Lista de órdenes" });
  const codes = list.getByText(/^OR-\d{4}-\d{4}$/).filter({ visible: true });
  await expect(codes).toHaveText([code(2), code(1)]);

  // «Ver todas» quita el filtro.
  await list.getByRole("link", { name: "Ver todas", exact: true }).click();
  await expect(page).toHaveURL("/work-orders");
  await expect(visibleText(page, "6 órdenes", { exact: true })).toBeVisible();

  // Un estado sin órdenes muestra su propio aviso.
  await page.goto("/");
  await countLink(page, "Entregada", "0 órdenes").click();
  await expect(page).toHaveURL("/work-orders?estado=entregada");
  await expect(visibleText(page, "No hay órdenes en estado «Entregada».")).toBeVisible();
  await page.getByRole("link", { name: "Ver todas las órdenes" }).click();
  await expect(page).toHaveURL("/work-orders");
  await expect(visibleText(page, "6 órdenes", { exact: true })).toBeVisible();

  // Un filtro no válido se ignora: se listan todas.
  await page.goto("/work-orders?estado=quoted");
  await expect(visibleText(page, "6 órdenes", { exact: true })).toBeVisible();
  await page.goto("/work-orders?estado=en-taller");
  await expect(visibleText(page, "1 orden en estado «En taller»")).toBeVisible();
  await expect(list.getByText(/^OR-\d{4}-\d{4}$/).filter({ visible: true })).toHaveText([code(5)]);
});

test("con más de 10 presupuestos pendientes, el panel muestra 10 y enlaza a todos", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const [customerId] = await seedCustomers(user, [{ name: "Ana García", phone: "612345678" }]);
  const [vehicleId] = await seedVehicles(user, [
    { customer_id: customerId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
  ]);
  if (!vehicleId) {
    throw new Error("No se ha creado el vehículo de prueba.");
  }
  await seedWorkOrders(
    user,
    Array.from({ length: 12 }, (_, index) => ({ vehicleId, mileageKm: 1000 + index })),
  );
  await loginThroughUi(page, user);

  await expect(countLink(page, "Presupuestada", "12 órdenes")).toBeVisible();
  const quotesSection = section(page, "Presupuestos pendientes");
  const quotes = quotesSection.getByRole("listitem");
  await expect(quotes).toHaveCount(10);
  // Las más antiguas primero: de la 1 a la 10.
  await expect(quotes.nth(0)).toContainText(code(1));
  await expect(quotes.nth(9)).toContainText(code(10));
  await expect(quotesSection.getByText("10 de 12 órdenes")).toBeVisible();

  const seeAll = quotesSection.getByRole("link", {
    name: "Ver todas: presupuestos pendientes",
    exact: true,
  });
  await expect(seeAll).toHaveAttribute("href", "/work-orders?estado=presupuestada");
  // Las otras listas no tienen «Ver todas».
  await expect(page.getByRole("link", { name: /^Ver todas/ })).toHaveCount(1);
  await seeAll.click();
  await expect(page).toHaveURL("/work-orders?estado=presupuestada");
  await expect(visibleText(page, "12 órdenes en estado «Presupuestada»")).toBeVisible();
});

test("sin órdenes, el panel muestra ceros y las listas vacías, y no ve las de otro taller", async ({
  page,
}) => {
  // Otro taller con órdenes en todos los estados de las listas.
  const other = await createTestUser();
  try {
    await seedWorkshopWithOrders(other);
    await seedCustomers(user, []);
    await loginThroughUi(page, user);

    for (const label of [
      "Presupuestada",
      "Aceptada",
      "Rechazada",
      "En taller",
      "Lista",
      "Entregada",
    ]) {
      await expect(countLink(page, label, "0 órdenes")).toBeVisible();
    }
    await expect(
      section(page, "Presupuestos pendientes").getByText("No hay presupuestos pendientes."),
    ).toBeVisible();
    await expect(
      section(page, "Coches en taller").getByText("No hay coches en el taller."),
    ).toBeVisible();
    await expect(
      section(page, "Listos para entregar").getByText("No hay coches listos para entregar."),
    ).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(6);
    await expect(page.getByText(/1234BCD|5678FGH|9012JKL|Ana García|Luis Pérez/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Llamar a/ })).toHaveCount(0);
  } finally {
    await deleteTestUser(other);
  }
});

test("el buscador del panel lleva a la búsqueda de vehículos por matrícula", async ({ page }) => {
  await seedWorkshopWithOrders(user);
  await loginThroughUi(page, user);

  const search = page.getByRole("searchbox", { name: "Buscar por matrícula" });
  await search.fill("9012 jkl");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL("/vehicles?q=9012+jkl");
  await expect(page.getByRole("heading", { name: "Vehículos", level: 1 })).toBeVisible();
  await expect(visibleText(page, "1 vehículo para «9012 jkl»")).toBeVisible();
  await expect(visibleText(page, "9012JKL").first()).toBeVisible();
});

test("el panel cabe en 360 px y sus controles miden al menos 44 px", async ({ page }) => {
  await seedWorkshopWithOrders(user);
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);

  await expect(
    section(page, "Listos para entregar").getByRole("link", { name: /^Llamar a/ }),
  ).toBeVisible();
  await expectFitsAndTouchable(page, "Panel con órdenes");

  await page.goto("/work-orders?estado=presupuestada");
  await expect(visibleText(page, "2 órdenes en estado «Presupuestada»")).toBeVisible();
  await expectFitsAndTouchable(page, "Órdenes filtradas por estado");
});
