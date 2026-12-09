import { expect, hasRoleSession, roleState, type SeededRole, test } from "./fixtures/auth";

type RoleRouteMatrix = {
  role: SeededRole;
  allowed: string[];
  forbidden: string[];
};

const roleMatrices: RoleRouteMatrix[] = [
  {
    role: "requester",
    allowed: ["/requisitions/new", "/requisitions/my-requests", "/delivery/acceptance"],
    forbidden: ["/requisitions/approvals", "/inventory/issue-queue", "/purchasing/orders"],
  },
  {
    role: "requisition_approver",
    allowed: ["/requisitions/approvals", "/requisitions/rejected", "/delivery/rdr"],
    forbidden: ["/requisitions/new", "/inventory/issue-queue", "/purchasing/orders"],
  },
  {
    role: "inventory_custodian",
    allowed: ["/inventory/items", "/inventory/issue-queue", "/inventory/dispatch", "/delivery/receiving"],
    forbidden: ["/requisitions/new", "/requisitions/approvals", "/inventory/delivery-gate"],
  },
  {
    role: "inventory_manager",
    allowed: ["/inventory/items", "/inventory/delivery-gate", "/inventory/adjustments", "/inventory/low-stock"],
    forbidden: ["/inventory/issue-queue", "/inventory/dispatch", "/requisitions/new"],
  },
  {
    role: "purchasing_staff",
    allowed: ["/purchasing/suppliers", "/purchasing/requisitions", "/purchasing/orders", "/delivery/sdr"],
    forbidden: ["/purchasing/accounting-review", "/inventory/issue-queue", "/requisitions/new"],
  },
  {
    role: "accounting_associate",
    allowed: ["/purchasing/accounting-review", "/purchasing/open-orders"],
    forbidden: ["/purchasing/suppliers", "/purchasing/orders", "/inventory/issue-queue"],
  },
  {
    role: "delivery_operations",
    allowed: ["/delivery/receiving", "/delivery/internal", "/delivery/acceptance", "/delivery/return-inspection"],
    forbidden: ["/delivery/sdr", "/delivery/rdr", "/inventory/issue-queue"],
  },
  {
    role: "system_administrator",
    allowed: ["/admin/users", "/requisitions/new", "/inventory/items", "/purchasing/orders"],
    forbidden: [],
  },
];

for (const { role, allowed, forbidden } of roleMatrices) {
  test.describe(`permissions: ${role}`, () => {
    test.use({ storageState: roleState(role) });

    test.beforeEach(() => {
      test.skip(!hasRoleSession(role), `No saved session for ${role} (run auth setup with SEED_USER_PASSWORD).`);
    });

    test(`${role} reaches its own screens`, async ({ page }) => {
      for (const route of allowed) {
        await page.goto(route);
        await expect(page).not.toHaveURL(/\/(login|forbidden|no-access)$/);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      }
    });

    if (forbidden.length > 0) {
      test(`QA-ACL-03: ${role} is blocked from other roles' screens without seeing record data`, async ({ page }) => {
        for (const route of forbidden) {
          await page.goto(route);
          await expect(page).toHaveURL(/\/forbidden$/);
          await expect(
            page.getByRole("heading", { name: "You can't open that screen" }),
          ).toBeVisible();
          await expect(page.getByRole("table")).toHaveCount(0);
        }
      });
    }
  });
}
