import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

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
