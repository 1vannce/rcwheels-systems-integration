import "server-only";

import { db, type Tx } from "@/db";
import { createAdminClient } from "@/lib/admin";

import {
  countAssignedUsers,
  findRoleIdByName,
  findUserByEmail,
  insertUserAccount,
  lockUsersForManagement,
  updateUserActive,
  updateUserApprover,
  updateUserRole,
  type UserManagementState,
} from "../repositories/user.repository";
import type { CreateUserInput } from "../schemas/user-management.schema";
import { BlockedActionError, InvalidInputError } from "../types/error.type";
import type { AppRole } from "../types/role.type";
import type { AppUser } from "../types/user.type";
import { recordAudit, runBusinessEvent } from "./audit.service";
import { authorizeRole } from "./authorization.service";

const adminRoles = ["system_administrator"] as const;

type ManagementAction =
  | "users.create"
  | "users.approver.set"
  | "users.approver.clear"
  | "users.role.change"
  | "users.password.reset"
  | "users.deactivate"
  | "users.reactivate";

function blockChange(
  message: string,
  userId: number,
  action: ManagementAction,
  details?: Record<string, unknown>,
): never {
  throw new BlockedActionError(message, {
    entityType: "users",
    entityId: userId,
    action,
    details,
  });
}

/**
 * Locks the acting administrator's row with the target rows, in user ID order,
 * and refuses if the actor is no longer an active System Administrator. The
 * session check runs before the transaction, so another administrator could
 * have deactivated or demoted the actor since. Because every management event
 * locks its actor, two administrators acting on each other run one after the
 * other, and the actor, who cannot change their own account, always remains an
 * active administrator.
 */
async function lockForManagement(
  tx: Tx,
  actor: AppUser,
  userIds: readonly number[],
  action: ManagementAction,
): Promise<UserManagementState[]> {
  const lockedUsers = await lockUsersForManagement(tx, [
    actor.userId,
    ...userIds,
  ]);
  const lockedActor = lockedUsers.find((user) => user.userId === actor.userId);

  if (
    !lockedActor ||
    !lockedActor.isActive ||
    lockedActor.role !== "system_administrator"
  ) {
    blockChange(
      "Your account can no longer manage users.",
      actor.userId,
      action,
    );
  }

  return lockedUsers;
}

function assignedUsersMessage(assignedCount: number, change: string): string {
  const people = assignedCount === 1 ? "person" : "people";

  return `Reassign ${assignedCount} ${people} to another Requisition Approver before ${change}. Inactive accounts count too.`;
}

function createAdminClientOrFail(
  failedAction: string,
): ReturnType<typeof createAdminClient> {
  try {
    return createAdminClient();
  } catch {
    console.error(
      `${failedAction}: the Supabase admin client is not configured (SUPABASE_SECRET_KEY).`,
    );
    throw new InvalidInputError(
      "Account administration is not configured on this server.",
    );
  }
}

async function validateAccountCreation(
  tx: Tx,
  actor: AppUser,
  email: string,
  approverId: number | null,
): Promise<void> {
  const lockedUsers = await lockForManagement(
    tx,
    actor,
    approverId === null ? [] : [approverId],
    "users.create",
  );
  const existingUser = await findUserByEmail(tx, email);

  if (existingUser) {
    blockChange(
      "An account with this email already exists.",
      existingUser.userId,
      "users.create",
    );
  }

  if (approverId === null) {
    return;
  }

  const approver = lockedUsers.find((user) => user.userId === approverId);

  if (
    !approver ||
    !approver.isActive ||
    approver.role !== "requisition_approver"
  ) {
    blockChange("Choose an active Requisition Approver.", 0, "users.create", {
      approverId,
    });
  }
}

function recordAccountCreationFailure(
  actor: AppUser,
  email: string,
  action: "users.create.failed" | "users.create.cleanup_failed",
  reason: string,
): Promise<void> {
  return recordAudit(db, {
    actorUserId: actor.userId,
    entityType: "users",
    entityId: 0,
    action,
    details: { email, reason },
  });
}

export async function createUserService(
  actor: AppUser,
  input: CreateUserInput,
): Promise<void> {
  const action = "users.create";
  await authorizeRole(actor, adminRoles, action);

  const email = input.email.trim().toLowerCase();
  await runBusinessEvent(actor.userId, (tx) =>
    validateAccountCreation(tx, actor, email, input.approverId),
  );

  const adminClient = createAdminClientOrFail(action);
  let authUserId: string;

  try {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password: input.temporaryPassword,
      email_confirm: true,
    });

    if (error || !data.user) {
      throw new Error("Authentication account creation failed.");
    }

    authUserId = data.user.id;
  } catch {
    await recordAccountCreationFailure(
      actor,
      email,
      "users.create.failed",
      "authentication_account_creation_failed",
    );
    throw new InvalidInputError(
      "Could not create the authentication account. Check the email and try again.",
    );
  }

  try {
    await runBusinessEvent(actor.userId, async (tx) => {
      await validateAccountCreation(tx, actor, email, input.approverId);

      const roleId = await findRoleIdByName(tx, input.role);

      if (roleId === null) {
        throw new InvalidInputError("Choose a valid role.");
      }

      const userId = await insertUserAccount(tx, {
        authUserId,
        email,
        fullName: input.fullName,
        roleId,
        isMechanic: input.isMechanic,
        approverId: input.approverId,
      });

      if (userId === null) {
        throw new Error("The user profile was not returned after insertion.");
      }

      await recordAudit(tx, {
        actorUserId: actor.userId,
        entityType: "users",
        entityId: userId,
        action,
        details: {
          email,
          fullName: input.fullName,
          role: input.role,
          isMechanic: input.isMechanic,
          approverId: input.approverId,
        },
      });
    });
  } catch (error) {
    let cleanupFailed = false;

    try {
      const { error: deleteError } =
        await adminClient.auth.admin.deleteUser(authUserId);
      cleanupFailed = Boolean(deleteError);
    } catch {
      cleanupFailed = true;
    }

    if (cleanupFailed) {
      await recordAccountCreationFailure(
        actor,
        email,
        "users.create.cleanup_failed",
        "profile_creation_failed_and_auth_cleanup_failed",
      );
      throw new InvalidInputError(
        "The user profile could not be saved and its authentication account could not be removed. Contact a system administrator.",
      );
    }

    if (
      error instanceof BlockedActionError ||
      error instanceof InvalidInputError
    ) {
      throw error;
    }

    await recordAccountCreationFailure(
      actor,
      email,
      "users.create.failed",
      "profile_creation_failed",
    );
    throw new InvalidInputError(
      "Could not create the account. Please try again.",
    );
  }
}

export async function setUserApproverService(
  actor: AppUser,
  userId: number,
  approverId: number | null,
): Promise<void> {
  const action =
    approverId === null ? "users.approver.clear" : "users.approver.set";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockForManagement(
      tx,
      actor,
      approverId === null ? [userId] : [userId, approverId],
      action,
    );
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    if (approverId !== null) {
      if (approverId === userId) {
        blockChange(
          "A user cannot be their own Requisition Approver.",
          userId,
          action,
          {
            approverId,
          },
        );
      }

      const approver = lockedUsers.find((user) => user.userId === approverId);

      if (
        !approver ||
        !approver.isActive ||
        approver.role !== "requisition_approver"
      ) {
        blockChange("Choose an active Requisition Approver.", userId, action, {
          approverId,
        });
      }
    }

    await updateUserApprover(tx, userId, approverId);
    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action,
      details: { approverId },
    });
  });
}

export async function changeUserRoleService(
  actor: AppUser,
  userId: number,
  role: AppRole,
): Promise<void> {
  const action = "users.role.change";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockForManagement(tx, actor, [userId], action);
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    if (userId === actor.userId) {
      blockChange("You cannot change your own role.", userId, action);
    }

    if (
      target.role === "requisition_approver" &&
      role !== "requisition_approver"
    ) {
      const assignedCount = await countAssignedUsers(tx, userId);

      if (assignedCount > 0) {
        blockChange(
          assignedUsersMessage(assignedCount, "changing this role"),
          userId,
          action,
          { assignedUsers: assignedCount },
        );
      }
    }

    const roleId = await findRoleIdByName(tx, role);

    if (roleId === null) {
      throw new InvalidInputError("Choose a valid role.");
    }

    await updateUserRole(tx, userId, roleId);
    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action,
      details: { fromRole: target.role, toRole: role },
    });
  });
}

export async function deactivateUserService(
  actor: AppUser,
  userId: number,
): Promise<void> {
  const action = "users.deactivate";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockForManagement(tx, actor, [userId], action);
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    if (userId === actor.userId) {
      blockChange("You cannot deactivate your own account.", userId, action);
    }

    if (target.role === "requisition_approver") {
      const assignedCount = await countAssignedUsers(tx, userId);

      if (assignedCount > 0) {
        blockChange(
          assignedUsersMessage(assignedCount, "deactivating this account"),
          userId,
          action,
          { assignedUsers: assignedCount },
        );
      }
    }

    await updateUserActive(tx, userId, false);
    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action,
      details: { isActive: false },
    });
  });
}

export async function reactivateUserService(
  actor: AppUser,
  userId: number,
): Promise<void> {
  const action = "users.reactivate";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockForManagement(tx, actor, [userId], action);
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    await updateUserActive(tx, userId, true);
    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action,
      details: { isActive: true },
    });
  });
}

export async function resetUserPasswordService(
  actor: AppUser,
  userId: number,
  temporaryPassword: string,
): Promise<void> {
  const action = "users.password.reset";
  await authorizeRole(actor, adminRoles, action);

  const authUserId = await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockForManagement(tx, actor, [userId], action);
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    return target.authUserId;
  });

  const adminClient = createAdminClientOrFail(action);

  try {
    const { data, error } = await adminClient.auth.admin.updateUserById(
      authUserId,
      { password: temporaryPassword },
    );

    if (error || !data.user) {
      throw new Error("Authentication password update failed.");
    }
  } catch {
    await recordAudit(db, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action: "users.password.reset.failed",
      details: { reason: "authentication_password_update_failed" },
    });

    throw new InvalidInputError(
      "Could not reset the password. Please try again.",
    );
  }

  // The new password is already live in Supabase Auth, so a failed audit write
  // must not tell the administrator the reset failed.
  try {
    await recordAudit(db, {
      actorUserId: actor.userId,
      entityType: "users",
      entityId: userId,
      action,
      details: { passwordReset: true },
    });
  } catch {
    console.error(
      `${action}: the password was reset for user ${userId}, but the audit entry could not be written.`,
    );
  }
}
