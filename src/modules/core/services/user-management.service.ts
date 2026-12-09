import "server-only";


import { BlockedActionError } from "../types/error.type";
import {
  countAssignedUsers,
  lockUsersForManagement,
  updateUserActive,
  updateUserApprover,
} from "../repositories/user.repository";
import type { AppUser } from "../types/user.type";
import { recordAudit, runBusinessEvent } from "./audit.service";
import { authorizeRole } from "./authorization.service";

const adminRoles = ["system_administrator"] as const;

type ManagementAction =
  | "users.approver.set"
  | "users.approver.clear"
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

export async function setUserApproverService(
  actor: AppUser,
  userId: number,
  approverId: number | null,
): Promise<void> {
  const action = approverId === null ? "users.approver.clear" : "users.approver.set";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const lockedUsers = await lockUsersForManagement(
      tx,
      approverId === null ? [userId] : [userId, approverId],
    );
    const target = lockedUsers.find((user) => user.userId === userId);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    if (approverId !== null) {
      if (approverId === userId) {
        blockChange("A user cannot be their own Requisition Approver.", userId, action, {
          approverId,
        });
      }

      const approver = lockedUsers.find((user) => user.userId === approverId);

      if (!approver || !approver.isActive || approver.role !== "requisition_approver") {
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

export async function deactivateUserService(actor: AppUser, userId: number): Promise<void> {
  const action = "users.deactivate";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const [target] = await lockUsersForManagement(tx, [userId]);

    if (!target) {
      blockChange("User account not found.", userId, action);
    }

    if (userId === actor.userId) {
      blockChange("You cannot deactivate your own account.", userId, action);
    }

    if (target.role === "requisition_approver") {
      const assignedCount = await countAssignedUsers(tx, userId);

      if (assignedCount > 0) {
        const people = assignedCount === 1 ? "person" : "people";
        blockChange(
          `Reassign ${assignedCount} ${people} to another Requisition Approver before deactivating this account.`,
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

export async function reactivateUserService(actor: AppUser, userId: number): Promise<void> {
  const action = "users.reactivate";
  await authorizeRole(actor, adminRoles, action);

  await runBusinessEvent(actor.userId, async (tx) => {
    const [target] = await lockUsersForManagement(tx, [userId]);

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
