import { expect, test } from "@playwright/test";

test("la aplicación carga con el título correcto", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Gestión Taller/);
});
