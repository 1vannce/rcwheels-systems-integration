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
  findRoleIdByName: vi.fn(),
  lockUsersForManagement: vi.fn(),
  countAssignedUsers: vi.fn(),
  updateUserActive: vi.fn(),
  updateUserApprover: vi.fn(),
  updateUserRole: vi.fn(),
  insertAuditEntry: vi.fn(),
}));

const authAdmin = vi.hoisted(() => ({ updateUserById: vi.fn() }));

vi.mock("@/db", () => ({ db: database.db }));
vi.mock("@/lib/admin", () => ({
  createAdminClient: () => ({ auth: { admin: authAdmin } }),
}));
vi.mock("../repositories/user.repository", () => ({
  findRoleIdByName: repositories.findRoleIdByName,
  lockUsersForManagement: repositories.lockUsersForManagement,
  countAssignedUsers: repositories.countAssignedUsers,
  updateUserActive: repositories.updateUserActive,
  updateUserApprover: repositories.updateUserApprover,
  updateUserRole: repositories.updateUserRole,
}));
vi.mock("../repositories/audit.repository", () => ({
  insertAuditEntry: repositories.insertAuditEntry,
}));

import {
  changeUserRoleService,
  deactivateUserService,
  reactivateUserService,
  resetUserPasswordService,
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
    authUserId: `auth-user-${userId}`,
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
  repositories.findRoleIdByName.mockResolvedValue(5);
  authAdmin.updateUserById.mockResolvedValue({
    data: { user: { id: "auth-user-2" } },
    error: null,
  });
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

describe("role management", () => {
  it("changes a user's role and audits the previous and new roles", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
    ]);

    await changeUserRoleService(administrator, 2, "inventory_manager");

    expect(repositories.updateUserRole).toHaveBeenCalledWith(tx, 2, 5);
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.role.change",
      changeDetails: JSON.stringify({
        fromRole: "requester",
        toRole: "inventory_manager",
      }),
    });
  });

  it("does not allow the administrator to change their own role", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(administrator.userId, "system_administrator"),
    ]);

    await expect(
      changeUserRoleService(administrator, administrator.userId, "requester"),
    ).rejects.toThrow("You cannot change your own role.");

    expect(repositories.updateUserRole).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({ action: "blocked:users.role.change" }),
    );
  });

  it("keeps assigned Requisition Approvers in their role", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(3, "requisition_approver"),
    ]);
    repositories.countAssignedUsers.mockResolvedValue(2);

    await expect(
      changeUserRoleService(administrator, 3, "inventory_manager"),
    ).rejects.toThrow(
      "Reassign 2 people to another Requisition Approver before changing this role.",
    );

    expect(repositories.findRoleIdByName).not.toHaveBeenCalled();
    expect(repositories.updateUserRole).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({ action: "blocked:users.role.change" }),
    );
  });

  it("refuses a non-administrator and audits the refusal", async () => {
    const requester = makeUser(4, "requester");

    await expect(
      changeUserRoleService(requester, 2, "inventory_manager"),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(database.transaction).not.toHaveBeenCalled();
    expect(repositories.updateUserRole).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        actorUserId: requester.userId,
        action: "blocked:users.role.change",
      }),
    );
  });
});

describe("password reset", () => {
  const temporaryPassword = "temporary-password-123";

  it("updates the Supabase Auth password and audits without storing the password", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
    ]);

    await resetUserPasswordService(administrator, 2, temporaryPassword);

    expect(authAdmin.updateUserById).toHaveBeenCalledWith("auth-user-2", {
      password: temporaryPassword,
    });
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.password.reset",
      changeDetails: JSON.stringify({ passwordReset: true }),
    });
    expect(JSON.stringify(repositories.insertAuditEntry.mock.calls)).not.toContain(
      temporaryPassword,
    );
  });

  it("records a safe failure and does not expose provider details or the password", async () => {
    repositories.lockUsersForManagement.mockResolvedValue([
      managedUser(2, "requester"),
    ]);
    authAdmin.updateUserById.mockResolvedValue({
      data: { user: null },
      error: new Error(`provider rejected ${temporaryPassword}`),
    });

    await expect(
      resetUserPasswordService(administrator, 2, temporaryPassword),
    ).rejects.toMatchObject({
      name: "InvalidInputError",
      message: "Could not reset the password. Please try again.",
    });

    expect(authAdmin.updateUserById).toHaveBeenCalledWith("auth-user-2", {
      password: temporaryPassword,
    });
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(database.db, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 2,
      action: "users.password.reset.failed",
      changeDetails: JSON.stringify({
        reason: "authentication_password_update_failed",
      }),
    });
    expect(JSON.stringify(repositories.insertAuditEntry.mock.calls)).not.toContain(
      temporaryPassword,
    );
  });

  it("refuses a non-administrator before calling Supabase Auth", async () => {
    const requester = makeUser(4, "requester");

    await expect(
      resetUserPasswordService(requester, 2, temporaryPassword),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(database.transaction).not.toHaveBeenCalled();
    expect(authAdmin.updateUserById).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        actorUserId: requester.userId,
        action: "blocked:users.password.reset",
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
