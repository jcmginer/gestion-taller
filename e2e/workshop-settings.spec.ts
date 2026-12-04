import type { Page } from "@playwright/test";
import { expect, submitForm, test, visibleText } from "./support/test";
import {
  createTestUser,
  deleteTestUser,
  loginThroughUi,
  signedInClient,
  type TestUser,
} from "./support/users";
import { seedCustomers } from "./support/workshops";

let user: TestUser;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async ({ page }) => {
  // Se cierra la página antes de borrar el usuario (y, en cascada, su taller).
  await page.close();
  await deleteTestUser(user);
});

function field(page: Page, label: string) {
  return page.getByRole("textbox", { name: label, exact: true });
}

/** Datos de contacto guardados en la base de datos para el taller del usuario. */
async function savedContact() {
  const client = await signedInClient(user);
  const { data, error } = await client
    .from("workshops")
    .select("address, phone, email")
    .eq("owner_id", user.id)
    .single();
  if (error) {
    throw new Error(`No se ha podido leer el taller de prueba: ${error.message}`);
  }
  return data;
}

test("guarda la dirección, el teléfono y el email del taller validando cada campo", async ({
  page,
}) => {
  await seedCustomers(user, []);
  await loginThroughUi(page, user);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Ajustes del taller", level: 1 })).toBeVisible();
  await expect(page.getByRole("group", { name: "Datos de contacto" })).toBeVisible();

  const address = field(page, "Dirección (opcional)");
  const phone = field(page, "Teléfono (opcional)");
  const email = field(page, "Email (opcional)");
  for (const input of [address, phone, email]) {
    await expect(input).toHaveValue("");
  }

  // Datos no válidos: error junto a cada campo y se conserva lo escrito.
  const longAddress = "a".repeat(201);
  await address.fill(longAddress);
  await phone.fill("512 345 678");
  await email.fill("taller@");
  await submitForm(page, "Guardar ajustes");
  await expect(
    visibleText(page, "La dirección no puede tener más de 200 caracteres.", { exact: true }),
  ).toBeVisible();
  await expect(
    visibleText(page, "Escribe un teléfono español de 9 dígitos que empiece por 6, 7, 8 o 9.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(visibleText(page, "Escribe un email válido.", { exact: true })).toBeVisible();
  for (const input of [address, phone, email]) {
    await expect(input).toHaveAttribute("aria-invalid", "true");
  }
  await expect(address).toHaveValue(longAddress);
  await expect(phone).toHaveValue("512 345 678");
  await expect(email).toHaveValue("taller@");
  expect(await savedContact()).toEqual({ address: null, phone: null, email: null });

  // Datos válidos: el teléfono se guarda normalizado y se muestra agrupado.
  await address.fill("  Calle Mayor 1, 46001 Valencia ");
  await phone.fill("+34 961-23-45-67");
  await email.fill(" taller@example.com ");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  await expect(address).toHaveValue("Calle Mayor 1, 46001 Valencia");
  await expect(phone).toHaveValue("961 234 567");
  await expect(email).toHaveValue("taller@example.com");
  for (const input of [address, phone, email]) {
    await expect(input).toHaveAttribute("aria-invalid", "false");
  }
  expect(await savedContact()).toEqual({
    address: "Calle Mayor 1, 46001 Valencia",
    phone: "961234567",
    email: "taller@example.com",
  });

  // Al volver a la pantalla, siguen ahí.
  await page.reload();
  await expect(address).toHaveValue("Calle Mayor 1, 46001 Valencia");
  await expect(phone).toHaveValue("961 234 567");
  await expect(email).toHaveValue("taller@example.com");

  // Son opcionales: vaciarlos los borra.
  for (const input of [address, phone, email]) {
    await input.fill("");
  }
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  expect(await savedContact()).toEqual({ address: null, phone: null, email: null });
});

/** Nombre y CIF guardados en la base de datos para el taller del usuario. */
async function savedIdentity() {
  const client = await signedInClient(user);
  const { data, error } = await client
    .from("workshops")
    .select("name, tax_id")
    .eq("owner_id", user.id)
    .single();
  if (error) {
    throw new Error(`No se ha podido leer el taller de prueba: ${error.message}`);
  }
  return data;
}

test("cambia el nombre y el CIF del taller validando cada campo", async ({ page }) => {
  await seedCustomers(user, []);
  await loginThroughUi(page, user);
  await page.goto("/settings");

  const name = field(page, "Nombre del taller");
  const taxId = field(page, "CIF o NIF (opcional)");
  await expect(name).toHaveValue("Mi taller");
  await expect(taxId).toHaveValue("");

  // Nombre vacío y CIF con el dígito de control mal: errores junto a cada campo.
  await name.fill("   ");
  await taxId.fill("B12345675");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Escribe el nombre del taller.", { exact: true })).toBeVisible();
  await expect(
    visibleText(page, "Escribe un NIF, NIE o CIF válido (revisa la letra o el dígito final).", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(taxId).toHaveAttribute("aria-invalid", "true");
  await expect(taxId).toHaveValue("B12345675");

  // Nombre demasiado largo.
  const longName = "a".repeat(121);
  await name.fill(longName);
  await taxId.fill("");
  await submitForm(page, "Guardar ajustes");
  await expect(
    visibleText(page, "El nombre no puede tener más de 120 caracteres.", { exact: true }),
  ).toBeVisible();
  await expect(name).toHaveValue(longName);
  expect(await savedIdentity()).toEqual({ name: "Mi taller", tax_id: null });

  // Datos válidos: el CIF se guarda en mayúsculas y sin separadores.
  await name.fill("  Talleres Pérez ");
  await taxId.fill("b-12.345.674");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  await expect(name).toHaveValue("Talleres Pérez");
  await expect(taxId).toHaveValue("B12345674");
  await expect(name).toHaveAttribute("aria-invalid", "false");
  await expect(taxId).toHaveAttribute("aria-invalid", "false");
  expect(await savedIdentity()).toEqual({ name: "Talleres Pérez", tax_id: "B12345674" });

  // El nombre nuevo sale en la cabecera y, con el CIF, en el panel.
  await expect(page.getByTestId("workshop-name").filter({ visible: true })).toHaveText(
    "Talleres Pérez",
  );
  await page.goto("/");
  const summary = page.getByRole("region", { name: "Talleres Pérez" });
  await expect(summary.getByText("B12345674", { exact: true })).toBeVisible();

  // El CIF es opcional: vaciarlo lo borra.
  await page.goto("/settings");
  await taxId.fill("");
  await submitForm(page, "Guardar ajustes");
  await expect(visibleText(page, "Ajustes guardados.")).toBeVisible();
  expect(await savedIdentity()).toEqual({ name: "Talleres Pérez", tax_id: null });
});
