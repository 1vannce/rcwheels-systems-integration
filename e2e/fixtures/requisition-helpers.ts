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
  options: { itemOption: string; quantity: string; purpose: string },
): Promise<{ rfNumber: string; requisitionUrl: string }> {
  return withRolePage(browser, "requester", async (page) => {
    await page.goto("/requisitions/new");

    await page.getByLabel("Item").selectOption({ label: options.itemOption });
    await page.getByLabel("Quantity requested").fill(options.quantity);
    await page.getByLabel(/Purpose/).fill(options.purpose);
    await page.getByRole("button", { name: "Submit RF" }).click();

    const viewLink = page.getByRole("link", { name: "View my requests" });
    await expect(viewLink).toBeVisible();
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
    await expect(dialog).toBeHidden();
  });
}

export async function reserveFullRequisition(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_custodian", async (page) => {
    await page.goto("/inventory/issue-queue");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "Check stock" }).click();

    await expect(page).toHaveURL(/\/requisitions\/\d+/);
    await page.getByRole("button", { name: "Reserve stock" }).click();
    await expect(page.getByRole("heading", { name: new RegExp(rfNumber) })).toBeVisible();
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
    await row.getByRole("link", { name: "Prepare AR" }).click();

    await page.getByLabel("Delivery personnel").fill(options.deliveryPersonnel);
    if (options.sendQty !== undefined) {
      await page.getByLabel(`Quantity to send for ${options.itemName}`).fill(options.sendQty);
    }
    await page.getByRole("button", { name: "Prepare acknowledgement receipt" }).click();
    await expect(page.getByRole("heading", { name: new RegExp(options.rfNumber) })).toBeVisible();
  });
}

export async function setForDelivery(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_manager", async (page) => {
    await page.goto("/inventory/delivery-gate");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "Review for delivery" }).click();

    await page.getByRole("button", { name: "Set For Delivery" }).click();
    await expect(page.getByRole("heading", { name: new RegExp(rfNumber) })).toBeVisible();
  });
}

export async function dispatchRequisition(browser: Browser, rfNumber: string): Promise<void> {
  await withRolePage(browser, "inventory_custodian", async (page) => {
    await page.goto("/inventory/dispatch");
    await page.getByLabel("Search requests").fill(rfNumber);

    const row = page.getByRole("row", { name: new RegExp(rfNumber) });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "Dispatch" }).click();

    await page.getByRole("button", { name: "Dispatch items" }).click();
    await expect(page.getByRole("heading", { name: new RegExp(rfNumber) })).toBeVisible();
  });
}
