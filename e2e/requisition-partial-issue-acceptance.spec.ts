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

test.describe("Scenario 2: partial issue, then partial acceptance", () => {
  test.beforeEach(() => {
    const missing = requiredRoles.filter((role) => !hasRoleSession(role));
    test.skip(
      missing.length > 0,
      `Missing saved sessions for: ${missing.join(", ")} (run auth setup with SEED_USER_PASSWORD).`,
    );
  });

  test("partially issues, partially accepts with RDR, approves replacement, and keeps request open", async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const runId = Date.now();
    const { rfNumber, requisitionUrl } = await submitRequisition(browser, {
      itemCode: "VALVE-TR413",
      quantity: "4",
      purpose: `E2E Scenario 2 partial ${runId}`,
    });

    await approveRequisition(browser, rfNumber);
    await reserveFullRequisition(browser, rfNumber);

    // Partial issue: 3 out of 4 reserved.
    await prepareAr(browser, {
      rfNumber,
      deliveryPersonnel: "Arnel Bacus",
      itemName: "Tire valve TR413",
      sendQty: "3",
    });
    await setForDelivery(browser, rfNumber);
    await dispatchRequisition(browser, rfNumber);

    // Partial acceptance: accept 2 of the 3 delivered, reject 1 via RDR.
    await withRolePage(browser, "requester", async (page) => {
      await page.goto("/delivery/acceptance");
      const form = page.locator("form", { has: page.getByRole("heading", { name: rfNumber }) });
      await expect(form).toBeVisible();

      await form.getByLabel("Accepted (pc)").fill("2");
      await form.getByLabel(/What is wrong with the 1 pc you are rejecting/).fill("Damaged valve stem");
      await form.getByRole("button", { name: "Sign acknowledgement receipt" }).click();
      await expect(form).toBeHidden({ timeout: 15_000 });
    });

    // Approver decides replacement on the RDR (Connector F), keeping the request open.
    await withRolePage(browser, "requisition_approver", async (page) => {
      await page.goto("/delivery/rdr");
      const rdrItem = page.locator("li", { hasText: rfNumber });
      await expect(rdrItem).toBeVisible();
      await rdrItem.getByLabel("Reason for your decision").fill("Send replacement");
      await rdrItem.getByRole("button", { name: /Approve replacement of/ }).click();
      await expect(rdrItem.getByText("Replacement Approved")).toBeVisible({ timeout: 15_000 });

      await page.goto(requisitionUrl);
      await expect(page.getByRole("heading", { name: new RegExp(rfNumber) })).toBeVisible();
      await expect(page.getByText("Fulfilled", { exact: true })).toHaveCount(0);
    });
  });
});
