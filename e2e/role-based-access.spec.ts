import {
  expect,
  hasRoleSession,
  roleEmails,
  test,
  type SeededRole,
} from "./fixtures/auth";
import {
  findRequisitionIdForPurpose,
  getLatestAuditId,
  getSeededUserState,
  listScreenAccessAuditsSince,
  requisitionExistsForUser,
  setSeededUserActive,
} from "./fixtures/database";
import { submitRequisition, withRolePage } from "./fixtures/requisition-helpers";

// Section 3 lists only these two entries as shared; other shared links stay in the absence check.
const sharedMenu = ["Dashboard", "Notifications"];

const roleMenus = {
  requester: [
    "New requisition",
    "My requests",
    "Acceptance and AR signing",
    "Requester discrepancies",
  ],
  requisition_approver: [
    "Approval queue",
    "Rejected reviews",
    "All requisitions",
    "Completed request",
    "Requester discrepancies",
  ],
  inventory_custodian: [
    "All requisitions",
    "Items",
    "Issue queue",
    "AR preparation",
    "Dispatch",
    "Adjustments",
    "Sales deductions",
    "Low-stock review",
    "Receiving queue",
    "Supplier discrepancies",
    "Return inspection",
  ],
  inventory_manager: [
    "All requisitions",
    "Items",
    "Delivery gate",
    "Adjustments",
    "Low-stock review",
  ],
  purchasing_staff: [
    "Suppliers",
    "PR queue",
    "Purchase orders",
    "PO follow-up",
    "Supplier discrepancies",
  ],
  accounting_associate: ["Accounting review", "PO follow-up"],
  delivery_operations: [
    "Receiving queue",
    "Internal delivery queue",
    "Acceptance and AR signing",
    "Return inspection",
  ],
} as const;

const allRoleMenus = [...new Set(Object.values(roleMenus).flat())];
const unlistedSharedMenus = ["Forms", "Exceptions", "In flight"];
const menuLabels = [...new Set([...sharedMenu, ...allRoleMenus, ...unlistedSharedMenus])];

const menuExpectations: Array<{ account: SeededRole; expected: readonly string[] }> = [
  { account: "requester", expected: [...sharedMenu, ...roleMenus.requester] },
  { account: "mechanic1", expected: [...sharedMenu, ...roleMenus.requester] },
  { account: "mechanic2", expected: [...sharedMenu, ...roleMenus.requester] },
  {
    account: "requisition_approver",
    expected: [...sharedMenu, ...roleMenus.requisition_approver],
  },
  { account: "depthead", expected: [...sharedMenu, ...roleMenus.requisition_approver] },
  { account: "inventory_custodian", expected: [...sharedMenu, ...roleMenus.inventory_custodian] },
  { account: "inventory_manager", expected: [...sharedMenu, ...roleMenus.inventory_manager] },
  { account: "purchasing_staff", expected: [...sharedMenu, ...roleMenus.purchasing_staff] },
  { account: "accounting_associate", expected: [...sharedMenu, ...roleMenus.accounting_associate] },
  { account: "delivery_operations", expected: [...sharedMenu, ...roleMenus.delivery_operations] },
  { account: "system_administrator", expected: [...sharedMenu, ...allRoleMenus] },
];

for (const { account, expected } of menuExpectations) {
  test(`QA-ACL-01: ${roleEmails[account]} sees only its expected menu entries`, async ({ browser }) => {
    test.skip(
      !hasRoleSession(account),
      `No saved session for ${account} (run auth setup with SEED_USER_PASSWORD).`,
    );

    await withRolePage(browser, account, async (page) => {
      await page.goto("/dashboard");
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      for (const label of expected) {
        await expect(page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
      }

      // Account administration is a documented known gap and is intentionally excluded.
      for (const label of menuLabels.filter((candidate) => !expected.includes(candidate))) {
        await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
      }
    });
  });
}

test("QA-ACL-04: refused screens are audited with the correct actor and role", async ({ browser }) => {
  test.skip(
    !hasRoleSession("requester"),
    "No saved session for requester (run auth setup with SEED_USER_PASSWORD).",
  );

  const screens = [
    { path: "/inventory/items", name: "inventory-item-list" },
    { path: "/requisitions/approvals", name: "requisition-approval-queue" },
    { path: "/purchasing/accounting-review", name: "purchasing-accounting-review" },
  ];
  const beforeAuditId = await getLatestAuditId();

  await withRolePage(browser, "requester", async (page) => {
    for (const screen of screens) {
      await page.goto(screen.path);
      await expect(page).toHaveURL(/\/forbidden$/);
      await expect(
        page.getByRole("heading", { name: "You can't open that screen" }),
      ).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(0);
    }
  });

  const auditRows = await listScreenAccessAuditsSince(beforeAuditId, roleEmails.requester);
  for (const screen of screens) {
    const action = `blocked:open-screen:${screen.name}`;
    const entries = auditRows.filter((entry) => entry.action === action);
    expect(entries, `expected an audit entry for ${action}`).not.toHaveLength(0);
    expect(entries.every((entry) => entry.actorEmail === roleEmails.requester)).toBe(true);
    expect(entries.every((entry) => entry.actorRole === "requester")).toBe(true);
  }
});

test("QA-ACL-07: requesters see only their own requests and cannot open another requester's RF", async ({
  browser,
}) => {
  const accounts: SeededRole[] = ["requester", "mechanic1"];
  const missing = accounts.filter((account) => !hasRoleSession(account));
  test.skip(missing.length > 0, `Missing saved sessions for: ${missing.join(", ")}.`);

  test.setTimeout(120_000);
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ownerPurpose = `QA-ACL-07 owner ${runId}`;
  const otherPurpose = `QA-ACL-07 other ${runId}`;
  const ownerRequest = await submitRequisition(browser, {
    itemCode: "VALVE-TR413",
    quantity: "1",
    purpose: ownerPurpose,
  });
  const otherRequest = await submitRequisition(
    browser,
    {
      itemCode: "VALVE-TR413",
      quantity: "1",
      purpose: otherPurpose,
    },
    "mechanic1",
  );

  await withRolePage(browser, "requester", async (page) => {
    await page.goto("/requisitions/my-requests");
    await expect(page.getByRole("row", { name: new RegExp(ownerRequest.rfNumber) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(otherRequest.rfNumber) })).toHaveCount(0);
  });

  await withRolePage(browser, "mechanic1", async (page) => {
    await page.goto("/requisitions/my-requests");
    await expect(page.getByRole("row", { name: new RegExp(otherRequest.rfNumber) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(ownerRequest.rfNumber) })).toHaveCount(0);

    await page.goto(ownerRequest.requisitionUrl);
    await expect(page.getByRole("heading", { name: /could not be found/i })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: new RegExp(ownerRequest.rfNumber) }),
    ).toHaveCount(0);
  });
});

test("QA-ACL-08: approvers see only assigned requests and cannot open another approver's RF", async ({
  browser,
}) => {
  const accounts: SeededRole[] = [
    "requester",
    "mechanic1",
    "requisition_approver",
    "depthead",
  ];
  const missing = accounts.filter((account) => !hasRoleSession(account));
  test.skip(missing.length > 0, `Missing saved sessions for: ${missing.join(", ")}.`);

  test.setTimeout(120_000);
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const rosaRequest = await submitRequisition(browser, {
    itemCode: "VALVE-TR413",
    quantity: "1",
    purpose: `QA-ACL-08 Rosa ${runId}`,
  });
  const danteRequest = await submitRequisition(
    browser,
    {
      itemCode: "VALVE-TR413",
      quantity: "1",
      purpose: `QA-ACL-08 Dante ${runId}`,
    },
    "mechanic1",
  );

  await withRolePage(browser, "requisition_approver", async (page) => {
    await page.goto("/requisitions/approvals");
    await expect(page.getByRole("row", { name: new RegExp(rosaRequest.rfNumber) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(danteRequest.rfNumber) })).toHaveCount(0);

    await page.goto(danteRequest.requisitionUrl);
    await expect(page.getByRole("heading", { name: /could not be found/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Approve/ })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: new RegExp(danteRequest.rfNumber) }),
    ).toHaveCount(0);
  });

  await withRolePage(browser, "depthead", async (page) => {
    await page.goto("/requisitions/approvals");
    await expect(page.getByRole("row", { name: new RegExp(danteRequest.rfNumber) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(rosaRequest.rfNumber) })).toHaveCount(0);

    await page.goto(rosaRequest.requisitionUrl);
    await expect(page.getByRole("heading", { name: /could not be found/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Approve/ })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: new RegExp(rosaRequest.rfNumber) }),
    ).toHaveCount(0);
  });
});

test("QA-ACL-09: an inactive requester cannot sign in and their requisition history remains", async ({
  browser,
}) => {
  test.skip(!process.env.SEED_USER_PASSWORD, "SEED_USER_PASSWORD is not set.");
  test.setTimeout(120_000);
  const email = roleEmails.requester;
  const originalUser = await getSeededUserState(email);
  expect(originalUser.isActive).toBe(true);

  const purpose = `QA-ACL-09 inactive account ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { rfNumber } = await submitRequisition(browser, {
    itemCode: "VALVE-TR413",
    quantity: "1",
    purpose,
  });
  const requisitionId = await findRequisitionIdForPurpose(email, purpose);
  expect(requisitionId, `expected to find created RF ${rfNumber}`).not.toBeNull();

  await setSeededUserActive(email, false);
  try {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(process.env.SEED_USER_PASSWORD ?? "");
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.getByLabel("Password").fill("");

      await expect(page).toHaveURL(/\/login$/);
      await expect(
        page.getByRole("alert").filter({ hasText: "This account has no access to" }),
      ).toBeVisible();
      expect(await requisitionExistsForUser(email, requisitionId!)).toBe(true);
    } finally {
      await context.close();
    }
  } finally {
    await setSeededUserActive(email, originalUser.isActive);
  }
});
