import { expect, hasRoleSession, test } from "./fixtures/auth";
import { withRolePage } from "./fixtures/requisition-helpers";

test.describe("Requisition form item trash button", () => {
  test.beforeEach(() => {
    test.skip(
      !hasRoleSession("requester"),
      "Missing saved session for requester (run auth setup with SEED_USER_PASSWORD).",
    );
  });

  test("removes items when clicking the trash button", async ({ browser }) => {
    await withRolePage(browser, "requester", async (page) => {
      await page.goto("/requisitions/new");

      await expect(page.getByRole("combobox", { name: /^Item 1\b/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove item 1" })).toBeVisible();

      // Add a second item so we can test removing one of multiple items
      await page.getByRole("button", { name: "Add item" }).click();
      await expect(page.getByRole("combobox", { name: /^Item 2\b/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove item 2" })).toBeVisible();

      // Remove the first item; the remaining item re-indexes to Item 1
      await page.getByRole("button", { name: "Remove item 1" }).click();
      await expect(page.getByRole("combobox", { name: /^Item 2\b/ })).toBeHidden();
      await expect(page.getByRole("combobox", { name: /^Item 1\b/ })).toBeVisible();

      // Remove the last remaining item; empty state should appear
      await page.getByRole("button", { name: "Remove item 1" }).click();
      await expect(page.getByRole("combobox", { name: /^Item 1\b/ })).toBeHidden();
      await expect(page.getByText("No items added yet")).toBeVisible();

      // Can still add an item back after removing all items
      await page.getByRole("button", { name: "Add item" }).click();
      await expect(page.getByText("No items added yet")).toBeHidden();
      await expect(page.getByRole("combobox", { name: /^Item 1\b/ })).toBeVisible();
    });
  });
});
