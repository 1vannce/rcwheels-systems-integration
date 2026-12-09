import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures/auth";

test.use({ trace: "off" });

const password = process.env.SEED_USER_PASSWORD;

const seededAccounts = [
  { email: "requester@rcwheels.test", fullName: "Rosa Villareal" },
  { email: "mechanic1@rcwheels.test", fullName: "Dante Abellana" },
  { email: "mechanic2@rcwheels.test", fullName: "Jun Paredes" },
  { email: "approver@rcwheels.test", fullName: "Marites Lim" },
  { email: "depthead@rcwheels.test", fullName: "Ramon Go" },
  { email: "custodian@rcwheels.test", fullName: "Liza Cabrera" },
  { email: "invmanager@rcwheels.test", fullName: "Nestor Uy" },
  { email: "purchasing@rcwheels.test", fullName: "Carla Mendez" },
  { email: "accounting@rcwheels.test", fullName: "Paolo Sy" },
  { email: "delivery@rcwheels.test", fullName: "Arnel Bacus" },
  { email: "admin@rcwheels.test", fullName: "Grace Tan" },
] as const;

async function signIn(page: Page, email: string) {
  test.skip(!password, "SEED_USER_PASSWORD is not set; seed-account checks require the disposable test project.");

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("QA-ENV-09 health endpoint returns ok", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

for (const account of seededAccounts) {
  test(`QA-ENV-11 ${account.email} signs in`, async ({ page }) => {
    await signIn(page, account.email);
  });

  test(`QA-ENV-12 user menu shows ${account.fullName}`, async ({ page }) => {
    await signIn(page, account.email);

    const userMenuButton = page.getByRole("button", {
      name: new RegExp(account.fullName),
    });
    await expect(userMenuButton).toBeVisible();
    await userMenuButton.click();

    const userMenu = page.getByRole("menu");
    await expect(userMenu).toContainText(account.fullName);
    await expect(userMenu).toContainText(account.email);
  });
}
