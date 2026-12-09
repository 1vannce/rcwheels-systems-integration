import { expect, hasRoleSession, test } from "./fixtures/auth";
import {
  approveRequisition,
  dispatchRequisition,
  prepareAr,
  reserveFullRequisition,
  setForDelivery,
  submitRequisition,
  withRolePage,
} from "./fixtures/requisition-helpers";

const requiredRoles = [
  "requester",
  "requisition_approver",
  "inventory_custodian",
  "inventory_manager",
] as const;

test.describe("Scenario 1: request in stock, fully accepted", () => {
  test.beforeEach(() => {
    const missing = requiredRoles.filter((role) => !hasRoleSession(role));
    test.skip(
      missing.length > 0,
      `Missing saved sessions for: ${missing.join(", ")} (run auth setup with SEED_USER_PASSWORD).`,
    );
  });

  test("submits, approves, reserves, dispatches, accepts, and fulfils an in-stock requisition", async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const runId = Date.now();
    const { rfNumber, requisitionUrl } = await submitRequisition(browser, {
      itemCode: "VALVE-TR413",
      quantity: "2",
      purpose: `E2E Scenario 1 happy path ${runId}`,
    });

    await approveRequisition(browser, rfNumber);
    await reserveFullRequisition(browser, rfNumber);
    await prepareAr(browser, {
      rfNumber,
      deliveryPersonnel: "Arnel Bacus",
      itemName: "Tire valve TR413",
    });
    await setForDelivery(browser, rfNumber);
    await dispatchRequisition(browser, rfNumber);

    await withRolePage(browser, "requester", async (page) => {
      await page.goto("/delivery/acceptance");
      const form = page.locator("form", { has: page.getByRole("heading", { name: rfNumber }) });
      await expect(form).toBeVisible();
      await form.getByRole("button", { name: "Sign acknowledgement receipt" }).click();
      await expect(form).toBeHidden({ timeout: 15_000 });
    });

    await withRolePage(browser, "requisition_approver", async (page) => {
      await page.goto(requisitionUrl);
      await page.getByRole("button", { name: "Mark fulfilled" }).click();
      await expect(page.getByText("Fulfilled", { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });
    });
  });
});
