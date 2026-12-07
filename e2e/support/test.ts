import { expect, type Page, test as base } from "@playwright/test";

export { expect };

/**
 * `test` de Playwright que oculta el indicador de desarrollo de Next.js:
 * con `npm run dev` aparece flotando sobre la barra de navegación inferior en móvil
 * y taparía los enlaces. En producción no existe.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.addEventListener("DOMContentLoaded", () => document.head.appendChild(style));
    });
    await provide(page);
  },
});

/**
 * Margen para la respuesta de una Server Action. Con la máquina cargada, el servidor de
 * desarrollo puede tardar más de los 5 s por defecto de `expect` (ver revisión 006).
 */
export const SERVER_ACTION_TIMEOUT = 20_000;

/**
 * Envía el formulario pulsando el botón y espera a que llegue la respuesta de la Server Action.
 * Se espera a la respuesta (no a que desaparezca «Guardando…»): así el margen se aplica
 * aunque el botón no llegue a pintarse en estado de envío (ver revisión 010).
 */
export async function submitForm(page: Page, buttonName: string): Promise<void> {
  const response = page.waitForResponse(
    (candidate) =>
      candidate.request().method() === "POST" &&
      candidate.request().headers()["next-action"] !== undefined,
    { timeout: SERVER_ACTION_TIMEOUT },
  );
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  await response;
  // Con la respuesta ya recibida, React termina de aplicarla (y de navegar si redirige).
  await expect(page.getByRole("button", { name: /…$/ })).toHaveCount(0, {
    timeout: SERVER_ACTION_TIMEOUT,
  });
}

/**
 * Texto visible de la pantalla actual. Next.js conserva ocultas (no visibles) las pantallas
 * anteriores, y en el build de producción el mismo texto puede seguir ahí: p. ej. «Cliente: …»
 * en la tarjeta de la búsqueda y en el alta de la orden, o un error de un formulario anterior.
 */
export function visibleText(page: Page, text: string | RegExp, options?: { exact?: boolean }) {
  return page.getByText(text, options).filter({ visible: true });
}

/**
 * Comprueba que la pantalla abierta no tiene scroll horizontal (D-20) y que sus enlaces,
 * botones y campos visibles miden al menos 44 × 44 px (D-21). `label` identifica la pantalla
 * en los mensajes de error.
 */
export async function expectFitsAndTouchable(page: Page, label: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, label).toBe(0);

  const controls = page
    .getByRole("main")
    .locator("a:visible, button:visible, input:visible:not([type=checkbox]), textarea:visible");
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box?.height, `${label}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
    expect(box?.width, `${label}: ${await control.textContent()}`).toBeGreaterThanOrEqual(44);
  }
  // Las casillas se marcan tocando su etiqueta, que ocupa al menos 44 px de alto.
  const checkboxLabels = page.getByRole("main").locator("label:has(input[type=checkbox]):visible");
  for (const checkboxLabel of await checkboxLabels.all()) {
    const box = await checkboxLabel.boundingBox();
    expect(box?.height, `${label}: casilla`).toBeGreaterThanOrEqual(44);
    expect(box?.width, `${label}: casilla`).toBeGreaterThanOrEqual(44);
  }
}

/** Cabecera visible de la ficha de una orden: su número y la insignia de su estado actual. */
export function workOrderHeader(page: Page) {
  return page.getByTestId("work-order-header").filter({ visible: true });
}

/** Año actual en España: el que lleva el número de las órdenes. */
export function madridYear(): string {
  return new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Europe/Madrid" }).format(
    new Date(),
  );
}

/** Importe tal como lo muestra la app («129,30 €», con espacio duro antes del símbolo). */
export function euros(amount: string): RegExp {
  return new RegExp(`^${amount.replace(/\./g, "\\.")}\\s€$`);
}
