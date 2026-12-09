import fs from "node:fs";
import path from "node:path";
import { expect, test as setup } from "@playwright/test";

import { roleEmails, roleStatePath, seededRoles } from "./fixtures/auth";

const password = process.env.SEED_USER_PASSWORD;

setup("authenticate seeded accounts", async ({ browser }) => {
  setup.skip(!password, "SEED_USER_PASSWORD is not set; skipping account login setup.");
  setup.setTimeout(120_000);

  for (const role of seededRoles) {
    const statePath = roleStatePath(role);
    fs.mkdirSync(path.dirname(statePath), { recursive: true });

    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/login");
    await page.getByLabel("Email").fill(roleEmails[role]);
    await page.getByLabel("Password").fill(password!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel("Password").fill("");

    await expect(page).toHaveURL(/\/dashboard$/);
    await context.storageState({ path: statePath });
    await context.close();
  }
});
