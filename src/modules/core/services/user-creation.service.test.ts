import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Tx } from "@/db";

import { ForbiddenError, InvalidInputError } from "../types/error.type";
import type { AppUser } from "../types/user.type";

const database = vi.hoisted(() => {
  const transaction = vi.fn();

  return { db: { transaction }, transaction };
});

const repositories = vi.hoisted(() => ({
  countAssignedUsers: vi.fn(),
  findRoleIdByName: vi.fn(),
  findUserByEmail: vi.fn(),
  insertUserAccount: vi.fn(),
  lockUsersForManagement: vi.fn(),
  updateUserActive: vi.fn(),
  updateUserApprover: vi.fn(),
  insertAuditEntry: vi.fn(),
}));

const authAdmin = vi.hoisted(() => ({
  createUser: vi.fn(),
  deleteUser: vi.fn(),
}));
const adminClient = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@/db", () => ({ db: database.db }));
vi.mock("@/lib/admin", () => ({ createAdminClient: adminClient.create }));
vi.mock("../repositories/user.repository", () => ({
  countAssignedUsers: repositories.countAssignedUsers,
  findRoleIdByName: repositories.findRoleIdByName,
  findUserByEmail: repositories.findUserByEmail,
  insertUserAccount: repositories.insertUserAccount,
  lockUsersForManagement: repositories.lockUsersForManagement,
  updateUserActive: repositories.updateUserActive,
  updateUserApprover: repositories.updateUserApprover,
}));
vi.mock("../repositories/audit.repository", () => ({
  insertAuditEntry: repositories.insertAuditEntry,
}));

import { createUserService } from "./user-management.service";

const tx = {} as Tx;
const administrator: AppUser = {
  userId: 7,
  fullName: "Test Administrator",
  email: "admin@rcwheels.test",
  role: "system_administrator",
  approverId: null,
};
const requester: AppUser = {
  ...administrator,
  userId: 8,
  role: "requester",
};
const lockedAdministrator = {
  userId: administrator.userId,
  role: "system_administrator",
  approverId: null,
  isActive: true,
};
const input = {
  fullName: "New User",
  email: "new.user@example.com",
  role: "requester" as const,
  temporaryPassword: "temporary123",
  isMechanic: true,
  approverId: 3,
};

beforeEach(() => {
  vi.clearAllMocks();
  adminClient.create.mockReturnValue({ auth: { admin: authAdmin } });
  database.transaction.mockImplementation(
    async (callback: (transaction: Tx) => Promise<unknown>) => callback(tx),
  );
  repositories.findUserByEmail.mockResolvedValue(null);
  repositories.lockUsersForManagement.mockResolvedValue([
    lockedAdministrator,
    {
      userId: 3,
      role: "requisition_approver",
      approverId: null,
      isActive: true,
    },
  ]);
  repositories.findRoleIdByName.mockResolvedValue(2);
  repositories.insertUserAccount.mockResolvedValue(22);
  authAdmin.createUser.mockResolvedValue({
    data: { user: { id: "new-auth-user-id" } },
    error: null,
  });
  authAdmin.deleteUser.mockResolvedValue({ error: null });
});

describe("createUserService", () => {
  it("creates the auth account, profile, and audit entry without auditing the password", async () => {
    await createUserService(administrator, input);

    expect(authAdmin.createUser).toHaveBeenCalledWith({
      email: input.email,
      password: input.temporaryPassword,
      email_confirm: true,
    });
    expect(repositories.insertUserAccount).toHaveBeenCalledWith(tx, {
      authUserId: "new-auth-user-id",
      email: input.email,
      fullName: input.fullName,
      roleId: 2,
      isMechanic: true,
      approverId: 3,
    });
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(tx, {
      actorUserId: administrator.userId,
      entityType: "users",
      entityId: 22,
      action: "users.create",
      changeDetails: JSON.stringify({
        email: input.email,
        fullName: input.fullName,
        role: input.role,
        isMechanic: true,
        approverId: 3,
      }),
    });
    expect(
      JSON.stringify(repositories.insertAuditEntry.mock.calls),
    ).not.toContain(input.temporaryPassword);
    expect(authAdmin.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses an email already in users before creating an auth account", async () => {
    repositories.findUserByEmail.mockResolvedValueOnce({ userId: 14 });

    await expect(createUserService(administrator, input)).rejects.toThrow(
      "An account with this email already exists.",
    );

    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        actorUserId: administrator.userId,
        entityType: "users",
        entityId: 14,
        action: "blocked:users.create",
      }),
    );
  });

  it("requires the assigned approver to be active and in the Requisition Approver role", async () => {
    repositories.lockUsersForManagement.mockResolvedValueOnce([
      lockedAdministrator,
      {
        userId: 3,
        role: "requisition_approver",
        approverId: null,
        isActive: false,
      },
    ]);

    await expect(createUserService(administrator, input)).rejects.toThrow(
      "Choose an active Requisition Approver.",
    );

    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        entityId: 0,
        action: "blocked:users.create",
      }),
    );
  });

  it("handles an auth-provider failure without returning provider details", async () => {
    authAdmin.createUser.mockResolvedValue({
      data: { user: null },
      error: new Error("provider failure"),
    });

    await expect(createUserService(administrator, input)).rejects.toMatchObject(
      {
        name: "InvalidInputError",
        message:
          "Could not create the authentication account. Check the email and try again.",
      },
    );

    expect(repositories.insertUserAccount).not.toHaveBeenCalled();
    expect(authAdmin.deleteUser).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        entityId: 0,
        action: "users.create.failed",
      }),
    );
    expect(
      JSON.stringify(repositories.insertAuditEntry.mock.calls),
    ).not.toContain(input.temporaryPassword);
  });

  it("deletes the new auth account when profile persistence fails", async () => {
    repositories.insertUserAccount.mockRejectedValue(
      new Error("database failure"),
    );

    await expect(
      createUserService(administrator, input),
    ).rejects.toBeInstanceOf(InvalidInputError);

    expect(authAdmin.deleteUser).toHaveBeenCalledWith("new-auth-user-id");
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        entityId: 0,
        action: "users.create.failed",
      }),
    );
    expect(
      JSON.stringify(repositories.insertAuditEntry.mock.calls),
    ).not.toContain(input.temporaryPassword);
  });

  it("keeps a specific refusal message after removing the new auth account", async () => {
    repositories.findRoleIdByName.mockResolvedValue(null);

    await expect(createUserService(administrator, input)).rejects.toThrow(
      "Choose a valid role.",
    );

    expect(authAdmin.deleteUser).toHaveBeenCalledWith("new-auth-user-id");
    expect(repositories.insertUserAccount).not.toHaveBeenCalled();
  });

  it("refuses an administrator deactivated or demoted since the session check", async () => {
    repositories.lockUsersForManagement.mockResolvedValueOnce([
      { ...lockedAdministrator, isActive: false },
      { userId: 3, role: "requisition_approver", approverId: null, isActive: true },
    ]);

    await expect(createUserService(administrator, input)).rejects.toThrow(
      "Your account can no longer manage users.",
    );

    expect(repositories.lockUsersForManagement).toHaveBeenCalledWith(tx, [
      administrator.userId,
      3,
    ]);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
  });

  it("names the missing server configuration instead of blaming the email", async () => {
    adminClient.create.mockImplementation(() => {
      throw new Error("SUPABASE_SECRET_KEY is required");
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(createUserService(administrator, input)).rejects.toMatchObject({
      name: "InvalidInputError",
      message: "Account administration is not configured on this server.",
    });

    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("SUPABASE_SECRET_KEY"),
    );
    expect(authAdmin.createUser).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("refuses a non-administrator before contacting Supabase Auth", async () => {
    await expect(createUserService(requester, input)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    expect(database.transaction).not.toHaveBeenCalled();
    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(repositories.insertAuditEntry).toHaveBeenCalledWith(
      database.db,
      expect.objectContaining({
        actorUserId: requester.userId,
        action: "blocked:users.create",
      }),
    );
  });
});
