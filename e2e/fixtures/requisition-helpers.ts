import { type Browser, expect } from "@playwright/test";

import { roleState, type SeededRole } from "./auth";

export async function withRolePage<T>(
  browser: Browser,
  role: SeededRole,
  fn: (page: import("@playwright/test").Page) => Promise<T>,
): Promise<T> {
  const context = await browser.newContext({ storageState: roleState(role) });
  const page = await context.newPage();
  try {
    return await fn(page);
  } finally {
    await context.close();
  }
}

export async function submitRequisition(
  browser: Browser,
  options: { itemCode: string; quantity: string; purpose: string },
  requester: SeededRole = "requester",
): Promise<{ rfNumber: string; requisitionUrl: string }> {
  return withRolePage(browser, requester, async (page) => {
    await page.goto("/requisitions/new");

    const itemSelect = page.getByRole("combobox", { name: /^Item 1\b/ });
    const itemOption = itemSelect.getByRole("option", {
      name: new RegExp(`^${options.itemCode}\\b`),
    });
    const itemValue = await itemOption.getAttribute("value");
    if (!itemValue) {
      throw new Error(`Could not find item option for ${options.itemCode}`);
    }
    await itemSelect.selectOption(itemValue);
    await page.getByLabel(/^Quantity/).fill(options.quantity);
    await page.getByLabel(/Purpose/).fill(options.purpose);
    await page.getByRole("button", { name: "Submit RF" }).click();

    const viewLink = page.getByRole("button", { name: "View my requests" });
    await expect(viewLink).toBeVisible({ timeout: 15_000 });
    await viewLink.click();

    await expect(page).toHaveURL(/\/requisitions\/my-requests/);
    const row = page.getByRole("row", { name: new RegExp(options.purpose) });
    await expect(row).toBeVisible();

    const rfLink = row.getByRole("link").first();
    const rfText = (await rfLink.textContent()) ?? "";
    const rfNumber = rfText.match(/RF-\d{6}-\d+/)?.[0];
    if (!rfNumber) {
      throw new Error(`Could not read RF number from row text: ${rfText}`);
    }

    await rfLink.click();
    await expect(page).toHaveURL(/\/requisitions\/\d+$/);
    const requisitionUrl = new URL(page.url()).pathname;

    return { rfNumber, requisitionUrl };
  });
}

export async function approveRequisition(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "requisition_approver", async (page) => {
    await page.goto("/requisitions/approvals");

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Review" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Approve request|Approve & notify inventory/ }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  });
}

export async function reserveFullRequisition(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_custodian", async (page) => {
    await page.goto("/inventory/issue-queue");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Check stock" }).click();

    await expect(page).toHaveURL(/\/requisitions\/\d+/);
    await page.getByRole("button", { name: "Reserve stock" }).click();
    await expect(page.getByRole("button", { name: "Reserve stock" })).toBeHidden({ timeout: 15_000 });
  });
}

export async function prepareAr(
  browser: Browser,
  options: { rfNumber: string; deliveryPersonnel: string; itemName: string; sendQty?: string },
): Promise<void> {
  await withRolePage(browser, "inventory_custodian", async (page) => {
    await page.goto("/inventory/ar-preparation");
    await page.getByLabel("Search requests").fill(options.rfNumber);

    const row = page.getByRole("row", { name: new RegExp(options.rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Prepare AR" }).click();

    await page.getByLabel("Delivery personnel").fill(options.deliveryPersonnel);
    if (options.sendQty !== undefined) {
      await page.getByLabel(`Quantity to send for ${options.itemName}`).fill(options.sendQty);
    }
    await page.getByRole("button", { name: "Prepare acknowledgement receipt" }).click();
    await expect(
      page.getByRole("button", { name: "Prepare acknowledgement receipt" }),
    ).toBeHidden({ timeout: 15_000 });
  });
}

export async function setForDelivery(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_manager", async (page) => {
    await page.goto("/inventory/delivery-gate");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Review for delivery" }).click();

    await page.getByRole("button", { name: "Set For Delivery" }).click();
    await expect(page.getByRole("button", { name: "Set For Delivery" })).toBeHidden({
      timeout: 15_000,
    });
  });
}

export async function dispatchRequisition(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_custodian", async (page) => {
    await page.goto("/inventory/dispatch");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Dispatch" }).click();

    await page.getByRole("button", { name: "Dispatch items" }).click();
    await expect(page.getByRole("button", { name: "Dispatch items" })).toBeHidden({
      timeout: 15_000,
    });
  });
}
