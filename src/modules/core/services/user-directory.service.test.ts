import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import { auditLog, users as userTable } from "@/db/schema";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";

import { ForbiddenError } from "../types/error.type";
import { appRoles } from "../types/role.type";
import type { AppRole } from "../types/role.type";
import type { AppUser } from "../types/user.type";
import { listUsersService } from "./user-directory.service";

describeWithDatabase("user directory service", () => {
  let users: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    users = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  it("lists inactive users with their role and assigned approver, without auth IDs", async () => {
    await db
      .update(userTable)
      .set({
        fullName: "A Test Requester",
        isActive: false,
        approverId: users.requisition_approver.userId,
      })
      .where(eq(userTable.userId, users.requester.userId));
    await db
      .update(userTable)
      .set({ fullName: "Z Test Administrator" })
      .where(eq(userTable.userId, users.system_administrator.userId));

    const rows = await listUsersService(users.system_administrator);
    const requester = rows.find((row) => row.userId === users.requester.userId);

    expect(rows).toHaveLength(appRoles.length);
    expect(rows[0].fullName).toBe("A Test Requester");
    expect(rows.at(-1)?.fullName).toBe("Z Test Administrator");
    expect(requester).toEqual({
      userId: users.requester.userId,
      fullName: "A Test Requester",
      email: "requester@rcwheels.test",
      role: "requester",
      isActive: false,
      approverId: users.requisition_approver.userId,
      approverName: users.requisition_approver.fullName,
    });
    expect(requester).not.toHaveProperty("authUserId");
  });

  it("refuses every role except the system administrator and audits the refusal", async () => {
    for (const role of appRoles.filter((candidate) => candidate !== "system_administrator")) {
      await expect(listUsersService(users[role])).rejects.toBeInstanceOf(ForbiddenError);
    }

    const entries = await db.select().from(auditLog);

    expect(entries).toHaveLength(appRoles.length - 1);
    expect(entries.every((entry) => entry.action === "blocked:users.list")).toBe(true);
  });
});
