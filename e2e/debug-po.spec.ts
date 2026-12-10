import { expect, roleEmails, test } from "./fixtures/auth";

test("signing in and opening purchase orders does not show the LCP issue", async ({ page }) => {
  test.setTimeout(90_000);
  const password = process.env.SEED_USER_PASSWORD;
  test.skip(!password, "SEED_USER_PASSWORD is not set");

  const consoleMessages: string[] = [];
  const pageErrors: string[] = [];
  const wallpaperRequests: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("request", (request) => {
    if (request.url().includes("magswallpaper")) {
      wallpaperRequests.push(request.url());
    }
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByLabel("Work email")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(wallpaperRequests).toEqual([]);

  await page.setViewportSize({ width: 1280, height: 800 });
  const wallpaper = page.locator("picture img");
  await expect
    .poll(() => wallpaper.evaluate((image) => (image as HTMLImageElement).currentSrc))
    .toContain("/_next/image");
  await expect
    .poll(() => wallpaper.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  expect(wallpaperRequests).toHaveLength(1);

  await page.getByLabel("Work email").fill(roleEmails.purchasing_staff);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });

  await page.goto("/purchasing/orders");
  await expect(page.getByRole("heading", { name: "Purchase orders" })).toBeVisible({ timeout: 30_000 });

  console.log("Console messages:", JSON.stringify(consoleMessages, null, 2));
  console.log("Page errors:", JSON.stringify(pageErrors, null, 2));
  expect(consoleMessages.join("\n")).not.toContain("magswallpaper");
  expect(pageErrors).toEqual([]);
});
