import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Tx } from "@/db";

import type { AppRole } from "../types/role.type";
import { ForbiddenError } from "../types/error.type";
import type { AppUser } from "../types/user.type";
import type { UserManagementState } from "../repositories/user.repository";

const database = vi.hoisted(() => {
  const transaction = vi.fn();

  return { db: { transaction }, transaction };
});

const repositories = vi.hoisted(() => ({
  lockUsersForManagement: vi.fn(),
  countAssignedUsers: vi.fn(),
  updateUserApprover: vi.fn(),
  updateUserActive: vi.fn(),
  insertAuditEntry: vi.fn(),
}));

vi.mock("@/db", () => ({ db: database.db }));
vi.mock("../repositories/user.repository", () => ({
  lockUsersForManagement: repositories.lockUsersForManagement,
  countAssignedUsers: repositories.countAssignedUsers,
  updateUserApprover: repositories.updateUserApprover,
  updateUserActive: repositories.updateUserActive,
}));
vi.mock("../repositories/audit.repository", () => ({
  insertAuditEntry: repositories.insertAuditEntry,
}));

import {
  deactivateUserService,
  reactivateUserService,
  setUserApproverService,
} from "./user-management.service";

const tx = {} as Tx;
const administrator = makeUser(1, "system_administrator");

function makeUser(userId: number, role: AppRole): AppUser {
  return {
    userId,
    email: `user${userId}@rcwheels.test`,
    fullName: `Test User ${userId}`,
    role,
    approverId: null,
  };
}

function managedUser(
  userId: number,
  role: AppRole,
  options: { approverId?: number | null; isActive?: boolean } = {},
): UserManagementState {
  return {
    userId,
    role,
    approverId: options.approverId ?? null,
    isActive: options.isActive ?? true,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  database.transaction.mockImplementation(
    async (callback: (transaction: Tx) => Promise<unknown>) => callback(tx),
  );
});

describe("setUserApproverService", () => {
  it("assigns an active Requisition Approver and audits in the transaction", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
      managedUser(3, "requisition_approver"),
    ]);

    await setUserApproverService(administrator, 2, 3);

    expect(repositories.updateUserApprover).toHaveBeenCalledWith(tx, 2, 3);
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.approver.set",
      changeDetails: JSON.stringify({ approverId: 3 }),
    });
  });

  it("clears an assigned Requisition Approver and audits the change", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester", { approverId: 3 }),
    ]);

    await setUserApproverService(administrator, 2, null);

    expect(repositories.updateUserApprover).toHaveBeenCalledWith(tx, 2, null);
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.approver.clear",
      changeDetails: JSON.stringify({ approverId: null }),
    });
  });

  it("does not allow assigning a user to themselves", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([managedUser(2, "requester")]);

    await expect(setUserApproverService(administrator, 2, 2)).rejects.toThrow(
      "A user cannot be their own Requisition Approver.",
    );

    expect(repositories.updateUserApprover).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({ action: "blocked:users.approver.set" }),
    );
  });

  it.each([
    ["inactive", managedUser(3, "requisition_approver", { isActive: false })],
    ["not a Requisition Approver", managedUser(3, "inventory_manager")],
  ])("rejects an approver who is %s", async (_reason, approver) => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
      approver,
    ]);

    await expect(setUserApproverService(administrator, 2, 3)).rejects.toThrow(
      "Choose an active Requisition Approver.",
    );

    expect(repositories.updateUserApprover).not.toHaveBeenCalled();
  });

  it("refuses a non-administrator and audits the refusal", async () => {
    const requester = makeUser(4, "requester");

    await expect(setUserApproverService(requester, 2, 3)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    expect(database.transaction).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        actorUserId: requester.userId,
        action: "blocked:users.approver.set",
      }),
    );
  });
});

describe("account activation", () => {
  it("does not allow the administrator to deactivate themselves", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(administrator.userId, "system_administrator"),
    ]);

    await expect(
      deactivateUserService(administrator, administrator.userId),
    ).rejects.toThrow("You cannot deactivate your own account.");

    expect(repositories.updateUserActive).not.toHaveBeenCalled();
  });

  it("reports how many people must be reassigned before deactivating an approver", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(3, "requisition_approver"),
    ]);
    repositories.countAssignedUsers.mockResolvedValue(4);

    await expect(deactivateUserService(administrator, 3)).rejects.toThrow(
      "Reassign 4 people to another Requisition Approver before deactivating this account.",
    );

    expect(repositories.updateUserActive).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        action: "blocked:users.deactivate",
        changeDetails: JSON.stringify({
          reason:
            "Reassign 4 people to another Requisition Approver before deactivating this account.",
          assignedUsers: 4,
        }),
      }),
    );
  });

  it("deactivates a user without assigned people and records the actor", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
    ]);

    await deactivateUserService(administrator, 2);

    expect(repositories.countAssignedUsers).not.toHaveBeenCalled();
    expect(repositories.updateUserActive).toHaveBeenCalledWith(tx, 2, false);
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.deactivate",
      changeDetails: JSON.stringify({ isActive: false }),
    });
  });

  it("reactivates an inactive user and records the actor", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester", { isActive: false }),
    ]);

    await reactivateUserService(administrator, 2);

    expect(repositories.updateUserActive).toHaveBeenCalledWith(tx, 2, true);
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.reactivate",
      changeDetails: JSON.stringify({ isActive: true }),
    });
  });
});
