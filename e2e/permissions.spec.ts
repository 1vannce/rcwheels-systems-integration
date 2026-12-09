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
    forbidden: ["/requisitions/approvals", "/inventory/issue-queue", "/purchasing/orders", "/admin/users"],
  },
  {
    role: "requisition_approver",
    allowed: ["/requisitions/approvals", "/requisitions/rejected", "/delivery/rdr"],
    forbidden: ["/requisitions/new", "/inventory/issue-queue", "/purchasing/orders", "/admin/users"],
  },
  {
    role: "inventory_custodian",
    allowed: ["/inventory/items", "/inventory/issue-queue", "/inventory/dispatch", "/delivery/receiving"],
    forbidden: ["/requisitions/new", "/requisitions/approvals", "/inventory/delivery-gate", "/admin/users"],
  },
  {
    role: "inventory_manager",
    allowed: ["/inventory/items", "/inventory/delivery-gate", "/inventory/adjustments", "/inventory/low-stock"],
    forbidden: ["/inventory/issue-queue", "/inventory/dispatch", "/requisitions/new", "/admin/users"],
  },
  {
    role: "purchasing_staff",
    allowed: ["/purchasing/suppliers", "/purchasing/requisitions", "/purchasing/orders", "/delivery/sdr"],
    forbidden: ["/purchasing/accounting-review", "/inventory/issue-queue", "/requisitions/new", "/admin/users"],
  },
  {
    role: "accounting_associate",
    allowed: ["/purchasing/accounting-review", "/purchasing/open-orders"],
    forbidden: ["/purchasing/suppliers", "/purchasing/orders", "/inventory/issue-queue", "/admin/users"],
  },
  {
    role: "delivery_operations",
    allowed: ["/delivery/receiving", "/delivery/internal", "/delivery/acceptance", "/delivery/return-inspection"],
    forbidden: ["/delivery/sdr", "/delivery/rdr", "/inventory/issue-queue", "/admin/users"],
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
      test(`${role} is blocked from other roles' screens`, async ({ page }) => {
        for (const route of forbidden) {
          await page.goto(route);
          await expect(page).toHaveURL(/\/(forbidden|no-access)$/);
        }
      });
    }
  });
}
