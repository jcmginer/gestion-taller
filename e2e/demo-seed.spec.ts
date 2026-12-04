import { countDemoWorkOrdersByStatus, DEMO_WORK_ORDERS } from "../src/lib/demo-seed";
import {
  deleteDemoUser,
  findDemoUser,
  localDemoEnv,
  randomDemoCredentials,
  runDemoSeed,
  type DemoCredentials,
} from "./support/demo-seed";
import { expect, expectFitsAndTouchable, test } from "./support/test";
import { loginThroughUi } from "./support/users";

/**
 * Datos de demostración (issue #8): tras `npm run demo:seed` contra Supabase local, el usuario
 * de demo entra y el panel tiene vida. Credenciales generadas en la propia prueba.
 */

let credentials: DemoCredentials;

test.beforeEach(() => {
  credentials = randomDemoCredentials();
});

test.afterEach(async ({ page }) => {
  await page.close();
  await deleteDemoUser(credentials);
});

function orders(count: number): string {
  return count === 1 ? "1 orden" : `${count} órdenes`;
}

test("el usuario de demo entra y el panel muestra los recuentos y las listas de la demo", async ({
  page,
}) => {
  test.slow();
  const run = await runDemoSeed(localDemoEnv(credentials));
  expect(run.stderr).toBe("");
  expect(run.code).toBe(0);
  const user = await findDemoUser(credentials);
  if (!user) {
    throw new Error("El script no ha creado el usuario de demo.");
  }

  await loginThroughUi(page, user);
  await expect(page.getByRole("heading", { name: "Panel", level: 1 })).toBeVisible();
  await expect(page.getByTestId("workshop-name").filter({ visible: true })).toHaveText(
    "Taller Demo",
  );

  const expected = countDemoWorkOrdersByStatus(DEMO_WORK_ORDERS);
  const labels: Array<[keyof typeof expected, string]> = [
    ["quoted", "Presupuestada"],
    ["approved", "Aceptada"],
    ["rejected", "Rechazada"],
    ["in_progress", "En taller"],
    ["ready", "Lista"],
    ["delivered", "Entregada"],
  ];
  const counts = page.getByRole("region", { name: "Órdenes por estado", exact: true });
  for (const [status, label] of labels) {
    expect(expected[status], label).toBeGreaterThan(0);
    await expect(
      counts.getByRole("link", { name: `${label}: ${orders(expected[status])}`, exact: true }),
    ).toBeVisible();
  }

  const list = (name: string) =>
    page.getByRole("region", { name, exact: true }).getByRole("listitem");
  await expect(list("Presupuestos pendientes")).toHaveCount(expected.quoted);
  await expect(list("Coches en taller")).toHaveCount(expected.in_progress);
  await expect(list("Listos para entregar")).toHaveCount(expected.ready);

  await expectFitsAndTouchable(page, "Panel con la demo");
});
