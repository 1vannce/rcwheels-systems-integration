import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import { roles, users } from "@/db/schema";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";

import type { AppRole } from "../types/role.type";
import type { AppUser } from "../types/user.type";
import {
  changeUserRoleService,
  deactivateUserService,
  setUserApproverService,
} from "./user-management.service";

// DB-backed: real row locks, two transactions at once. Skipped unless
// TEST_DATABASE_URL is set (see src/test/test-env.ts), as in CI.

describeWithDatabase("user management with concurrent requests", () => {
  let people: Record<AppRole, AppUser>;
  let secondAdministrator: AppUser;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();

    const [adminRole] = await db
      .select({ roleId: roles.roleId })
      .from(roles)
      .where(eq(roles.roleName, "system_administrator"));
    const [row] = await db
      .insert(users)
      .values({
        authUserId: crypto.randomUUID(),
        email: "second.admin@rcwheels.test",
        fullName: "Test second administrator",
        roleId: adminRole.roleId,
      })
      .returning();

    secondAdministrator = {
      userId: row.userId,
      email: row.email,
      fullName: row.fullName,
      role: "system_administrator",
      approverId: null,
    };
  });

  afterAll(closeDatabase);

  async function activeAdministratorCount(): Promise<number> {
    const rows = await db
      .select({ userId: users.userId })
      .from(users)
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .where(
        and(eq(users.isActive, true), eq(roles.roleName, "system_administrator")),
      );

    return rows.length;
  }

  function expectOneRefusedAsStale(results: PromiseSettledResult<void>[]) {
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { message: "Your account can no longer manage users." },
    });
  }

  it("lets only one of two administrators deactivate the other", async () => {
    const first = people.system_administrator;

    const results = await Promise.allSettled([
      deactivateUserService(first, secondAdministrator.userId),
      deactivateUserService(secondAdministrator, first.userId),
    ]);

    expectOneRefusedAsStale(results);
    expect(await activeAdministratorCount()).toBe(1);
  });

  it("lets only one of two administrators demote the other", async () => {
    const first = people.system_administrator;

    const results = await Promise.allSettled([
      changeUserRoleService(first, secondAdministrator.userId, "requester"),
      changeUserRoleService(secondAdministrator, first.userId, "requester"),
    ]);

    expectOneRefusedAsStale(results);
    expect(await activeAdministratorCount()).toBe(1);
  });

  it("never both assigns a requester to an approver and deactivates that approver", async () => {
    const admin = people.system_administrator;
    const approver = people.requisition_approver;

    const results = await Promise.allSettled([
      setUserApproverService(admin, people.requester.userId, approver.userId),
      deactivateUserService(admin, approver.userId),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);

    const [requester] = await db
      .select({ approverId: users.approverId })
      .from(users)
      .where(eq(users.userId, people.requester.userId));
    const [approverRow] = await db
      .select({ isActive: users.isActive })
      .from(users)
      .where(eq(users.userId, approver.userId));

    expect(requester.approverId === approver.userId && !approverRow.isActive).toBe(false);
  });
});
