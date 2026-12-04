import type { Page } from "@playwright/test";
import {
  expect,
  expectFitsAndTouchable,
  SERVER_ACTION_TIMEOUT,
  submitForm,
  test,
  visibleText,
  workOrderHeader,
} from "./support/test";
import {
  createTestUser,
  deleteTestUser,
  loginThroughUi,
  signedInClient,
  type TestUser,
} from "./support/users";
import { moveWorkOrderTo, seedCustomers, seedVehicles, seedWorkOrders } from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller y sus datos).
  await page.close();
  await deleteTestUser(user);
});

/** Los cinco botones posibles de cambio de estado (más los de confirmar). */
const STATUS_BUTTONS =
  /^(Aceptar presupuesto|Rechazar presupuesto|Pasar a taller|Marcar como lista|Entregar|Sí, rechazar presupuesto|Sí, entregar)$/;

/** Fecha y hora en hora de España, igual que la muestra la ficha. */
const madridDateTime = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

/** Abre una orden presupuestada con una línea y devuelve su id. */
async function seedOrder(): Promise<string> {
  const [customerId] = await seedCustomers(user, [{ name: "Ana García", phone: "612345678" }]);
  const [vehicleId] = await seedVehicles(user, [
    { customer_id: customerId, plate: "1234BCD", make: "Seat", model: "Ibiza" },
  ]);
  const [orderId] = await seedWorkOrders(user, [
    {
      vehicleId,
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
  ]);
  if (!orderId) {
    throw new Error("No se ha creado la orden de prueba.");
  }
  return orderId;
}

function statusRegion(page: Page) {
  return page.getByRole("region", { name: "Estado", exact: true });
}

/** Comprueba los botones de cambio de estado que ofrece la ficha (en orden). */
async function expectStatusButtons(page: Page, names: string[]) {
  await expect(statusRegion(page).getByRole("button", { name: STATUS_BUTTONS })).toHaveText(names);
}

/**
 * Comprueba el historial de estados: los estados en orden y que cada fecha y hora es la del
 * cambio (atributo `datetime`) escrita en hora de España.
 */
async function expectHistory(page: Page, statuses: string[]) {
  const items = page.getByRole("region", { name: "Historial de estados" }).getByRole("listitem");
  await expect(items).toHaveCount(statuses.length);
  for (const [index, status] of statuses.entries()) {
    const item = items.nth(index);
    await expect(item).toContainText(status);
    const time = item.locator("time");
    const dateTime = await time.getAttribute("datetime");
    const changedAt = new Date(dateTime ?? "");
    // Es un cambio de hace un momento.
    expect(Math.abs(Date.now() - changedAt.getTime())).toBeLessThan(10 * 60 * 1000);
    await expect(time).toHaveText(madridDateTime.format(changedAt));
    await expect(time).toHaveText(/^\d{1,2} de [a-z]+ de \d{4} a las \d{2}:\d{2}$/);
  }
}

/** Comprueba que la ficha ya no permite modificar la orden ni sus líneas. */
async function expectLocked(page: Page, orderId: string, statusLabel: string) {
  await expect(workOrderHeader(page)).toContainText(statusLabel);
  await expect(
    statusRegion(page).getByText(
      `Orden ${statusLabel.toLowerCase()}: ya no se pueden cambiar ni la orden ni sus líneas.`,
    ),
  ).toBeVisible();
  await expect(statusRegion(page).getByRole("button")).toHaveCount(0);
  const lines = page.getByRole("region", { name: "Líneas" });
  await expect(lines.getByText("Cambio de pastillas")).toBeVisible();
  await expect(lines.getByRole("link", { name: /^Añadir/ })).toHaveCount(0);
  await expect(lines.getByRole("link", { name: /^Editar línea/ })).toHaveCount(0);

  // Las pantallas de añadir y editar líneas no muestran el formulario.
  const client = await signedInClient(user);
  const { data: line } = await client.from("work_order_lines").select("id").single();
  for (const path of [
    `/work-orders/${orderId}/lines/new?kind=labour`,
    `/work-orders/${orderId}/lines/new?kind=part`,
    `/work-orders/${orderId}/lines/${line?.id}/edit`,
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "La orden no se puede modificar", level: 1 }),
      path,
    ).toBeVisible();
    await expect(
      visibleText(page, "Esta orden está entregada o rechazada y ya no se puede modificar."),
    ).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Añadir línea|Guardar|Borrar/ })).toHaveCount(0);
  }
  // Desde ahí se vuelve a la ficha. Se espera a que esté pintada antes de seguir navegando:
  // en WebKit, un `goto` durante la navegación del enlace la interrumpe.
  await page.getByRole("link", { name: "Volver a la orden" }).click();
  await expect(page).toHaveURL(`/work-orders/${orderId}`);
  await expect(workOrderHeader(page)).toContainText(statusLabel);
  await expect(statusRegion(page)).toBeVisible();
}

test("recorre el ciclo completo de la orden hasta entregada y queda bloqueada", async ({
  page,
}) => {
  const orderId = await seedOrder();
  await loginThroughUi(page, user);
  await page.goto(`/work-orders/${orderId}`);

  // Presupuestada: se puede aceptar o rechazar, y el alta es el primer registro del historial.
  await expect(workOrderHeader(page)).toContainText("Presupuestada");
  await expectStatusButtons(page, ["Aceptar presupuesto", "Rechazar presupuesto"]);
  await expectHistory(page, ["Presupuestada"]);
  // Mientras no esté bloqueada, las líneas se pueden añadir y editar.
  const lines = page.getByRole("region", { name: "Líneas" });
  await expect(lines.getByRole("link", { name: "Añadir mano de obra" })).toBeVisible();
  await expect(
    lines.getByRole("link", { name: "Editar línea: Cambio de pastillas" }),
  ).toBeVisible();

  await submitForm(page, "Aceptar presupuesto");
  await expect(workOrderHeader(page)).toContainText("Aceptada", { timeout: SERVER_ACTION_TIMEOUT });
  await expectStatusButtons(page, ["Pasar a taller"]);
  await expectHistory(page, ["Presupuestada", "Aceptada"]);

  await submitForm(page, "Pasar a taller");
  await expect(workOrderHeader(page)).toContainText("En taller", {
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expectStatusButtons(page, ["Marcar como lista"]);

  await submitForm(page, "Marcar como lista");
  await expect(workOrderHeader(page)).toContainText("Lista", { timeout: SERVER_ACTION_TIMEOUT });
  await expectStatusButtons(page, ["Entregar"]);
  await expect(lines.getByRole("link", { name: "Añadir recambio" })).toBeVisible();

  // Entregar pide confirmación; si se cancela, no cambia nada.
  await statusRegion(page).getByRole("button", { name: "Entregar", exact: true }).click();
  const confirmation = statusRegion(page).getByRole("group");
  await expect(confirmation).toContainText(
    "¿Entregar el vehículo? La orden quedará entregada y ya no se podrán cambiar ni ella ni sus líneas.",
  );
  await expect(confirmation.getByText(/^¿Entregar el vehículo\?/)).toBeFocused();
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(statusRegion(page).getByRole("button", { name: "Entregar" })).toBeFocused();
  await expect(workOrderHeader(page)).toContainText("Lista");

  await statusRegion(page).getByRole("button", { name: "Entregar", exact: true }).click();
  await submitForm(page, "Sí, entregar");
  await expect(workOrderHeader(page)).toContainText("Entregada", {
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expectHistory(page, ["Presupuestada", "Aceptada", "En taller", "Lista", "Entregada"]);
  await expectLocked(page, orderId, "Entregada");

  // La lista de órdenes muestra el estado nuevo.
  await page.goto("/work-orders");
  const list = page.getByRole("region", { name: "Lista de órdenes" });
  await expect(list.getByText("Entregada", { exact: true }).filter({ visible: true })).toHaveCount(
    1,
  );
});

test("rechazar el presupuesto pide confirmación y bloquea la orden", async ({ page }) => {
  const orderId = await seedOrder();
  await loginThroughUi(page, user);
  await page.goto(`/work-orders/${orderId}`);
  await expectStatusButtons(page, ["Aceptar presupuesto", "Rechazar presupuesto"]);

  await statusRegion(page).getByRole("button", { name: "Rechazar presupuesto" }).click();
  const confirmation = statusRegion(page).getByRole("group");
  await expect(confirmation).toContainText(
    "¿Rechazar el presupuesto? La orden quedará rechazada y ya no se podrán cambiar ni ella ni sus líneas.",
  );
  // Mientras se confirma, no se ofrecen las otras acciones.
  await expect(statusRegion(page).getByRole("button", { name: "Aceptar presupuesto" })).toHaveCount(
    0,
  );
  await submitForm(page, "Sí, rechazar presupuesto");
  await expect(workOrderHeader(page)).toContainText("Rechazada", {
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expectHistory(page, ["Presupuestada", "Rechazada"]);
  await expectLocked(page, orderId, "Rechazada");
});

test("si otra pestaña ya cambió el estado, avisa y la ficha se actualiza", async ({ page }) => {
  const orderId = await seedOrder();
  await loginThroughUi(page, user);
  await page.goto(`/work-orders/${orderId}`);
  await expectStatusButtons(page, ["Aceptar presupuesto", "Rechazar presupuesto"]);

  // Otra pestaña (misma sesión) acepta el presupuesto.
  const otherTab = await page.context().newPage();
  try {
    await otherTab.goto(`/work-orders/${orderId}`);
    await submitForm(otherTab, "Aceptar presupuesto");
    await expect(workOrderHeader(otherTab)).toContainText("Aceptada", {
      timeout: SERVER_ACTION_TIMEOUT,
    });
  } finally {
    await otherTab.close();
  }

  // Esta pestaña aún muestra «Presupuestada» e intenta rechazarlo.
  await expect(workOrderHeader(page)).toContainText("Presupuestada");
  await statusRegion(page).getByRole("button", { name: "Rechazar presupuesto" }).click();
  await submitForm(page, "Sí, rechazar presupuesto");
  await expect(
    statusRegion(page).getByRole("alert").filter({
      hasText:
        "El estado de la orden ha cambiado mientras tanto (quizá en otra pestaña). Ahora está «Aceptada». Revisa la ficha actualizada.",
    }),
  ).toBeVisible({ timeout: SERVER_ACTION_TIMEOUT });
  // La ficha ya muestra el estado actual y sus acciones; el rechazo no se ha aplicado.
  await expect(workOrderHeader(page)).toContainText("Aceptada");
  await expectStatusButtons(page, ["Pasar a taller"]);
  await expectHistory(page, ["Presupuestada", "Aceptada"]);

  // Si mientras tanto la orden se entrega en otro sitio, el aviso sigue a la vista junto a la
  // orden ya bloqueada.
  const client = await signedInClient(user);
  for (const [from, to] of [
    ["approved", "in_progress"],
    ["in_progress", "ready"],
    ["ready", "delivered"],
  ] as const) {
    const { error } = await client.rpc("change_work_order_status", {
      target_order_id: orderId,
      from_status: from,
      to_status: to,
    });
    expect(error).toBeNull();
  }
  await submitForm(page, "Pasar a taller");
  await expect(
    statusRegion(page).getByRole("alert").filter({
      hasText:
        "El estado de la orden ha cambiado mientras tanto (quizá en otra pestaña). Ahora está «Entregada». Revisa la ficha actualizada.",
    }),
  ).toBeVisible({ timeout: SERVER_ACTION_TIMEOUT });
  await expect(workOrderHeader(page)).toContainText("Entregada");
  await expect(
    statusRegion(page).getByText(
      "Orden entregada: ya no se pueden cambiar ni la orden ni sus líneas.",
    ),
  ).toBeVisible();
  await expect(statusRegion(page).getByRole("button")).toHaveCount(0);
});

test("la ficha con acciones, confirmación y orden bloqueada cabe en 360 px y sus controles miden al menos 44 px", async ({
  page,
}) => {
  const orderId = await seedOrder();
  await page.setViewportSize({ width: 360, height: 740 });
  await loginThroughUi(page, user);
  const client = await signedInClient(user);

  await moveWorkOrderTo(client, orderId, "ready");
  await page.goto(`/work-orders/${orderId}`);
  await expectStatusButtons(page, ["Entregar"]);
  await expectFitsAndTouchable(page, "orden lista");

  await statusRegion(page).getByRole("button", { name: "Entregar", exact: true }).click();
  await expect(statusRegion(page).getByRole("group")).toBeVisible();
  await expectFitsAndTouchable(page, "confirmación de entrega");

  await submitForm(page, "Sí, entregar");
  await expect(workOrderHeader(page)).toContainText("Entregada", {
    timeout: SERVER_ACTION_TIMEOUT,
  });
  await expectFitsAndTouchable(page, "orden entregada");
  await page.goto(`/work-orders/${orderId}/lines/new?kind=labour`);
  await expectFitsAndTouchable(page, "añadir línea a una orden entregada");
});

test("si la orden se entrega con un formulario de línea abierto, no se guarda y se explica por qué", async ({
  page,
}) => {
  const orderId = await seedOrder();
  await loginThroughUi(page, user);
  const client = await signedInClient(user);
  const { data: line } = await client.from("work_order_lines").select("id").single();
  const lockedMessage = "Esta orden está entregada o rechazada y ya no se puede modificar.";

  // Formularios abiertos mientras la orden aún está lista.
  await moveWorkOrderTo(client, orderId, "ready");
  await page.goto(`/work-orders/${orderId}/lines/new?kind=labour`);
  await expect(page.getByRole("heading", { name: "Añadir mano de obra", level: 1 })).toBeVisible();
  const addTab = page;
  const editTab = await page.context().newPage();
  try {
    await editTab.goto(`/work-orders/${orderId}/lines/${line?.id}/edit`);
    await expect(editTab.getByRole("heading", { name: "Editar línea", level: 1 })).toBeVisible();

    // Mientras tanto, la orden se entrega (p. ej. desde otro dispositivo).
    const { error } = await client.rpc("change_work_order_status", {
      target_order_id: orderId,
      from_status: "ready",
      to_status: "delivered",
    });
    expect(error).toBeNull();

    await addTab.getByRole("textbox", { name: "Trabajo", exact: true }).fill("Diagnosis");
    await addTab.getByRole("textbox", { name: "Horas", exact: true }).fill("1");
    await addTab.getByRole("textbox", { name: "Precio por hora, sin IVA", exact: true }).fill("30");
    await submitForm(addTab, "Añadir línea");
    await expect(addTab.getByRole("alert").filter({ hasText: lockedMessage })).toBeVisible();

    await editTab.getByRole("textbox", { name: "Horas", exact: true }).fill("2");
    await submitForm(editTab, "Guardar cambios");
    await expect(editTab.getByRole("alert").filter({ hasText: lockedMessage })).toBeVisible();

    await submitForm(editTab, "Borrar línea");
    await expect(
      editTab.getByRole("alert").filter({ hasText: lockedMessage }).filter({ visible: true }),
    ).toHaveCount(2);
  } finally {
    await editTab.close();
  }

  // La orden sigue con su única línea, sin cambios.
  const { data: lines } = await client
    .from("work_order_lines")
    .select("description, quantity_hundredths");
  expect(lines).toEqual([{ description: "Cambio de pastillas", quantity_hundredths: 100 }]);
});
