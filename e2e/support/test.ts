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
