import { expect, test } from "@playwright/test";
import { anonymousClient, randomEmail, randomPassword } from "./support/users";

// Sin registro público: los usuarios los da de alta el administrador.
test("el registro público está desactivado", async () => {
  const { data, error } = await anonymousClient().auth.signUp({
    email: randomEmail(),
    password: randomPassword(),
  });
  expect(data.user).toBeNull();
  expect(error?.code).toBe("signup_disabled");
});
