import "server-only";

import { and, asc, count, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Tx } from "@/db";
import { roles, users } from "@/db/schema";

import type { AppRole } from "../types/role.type";
import type { AppUser, UserDirectoryRow } from "../types/user.type";

const assignedApprover = alias(users, "assigned_approver");

export async function findActiveUserByAuthId(
  tx: Tx,
  authUserId: string,
): Promise<AppUser | null> {
  const [row] = await tx
    .select({
      userId: users.userId,
      email: users.email,
      fullName: users.fullName,
      role: roles.roleName,
      approverId: users.approverId,
    })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(and(eq(users.authUserId, authUserId), eq(users.isActive, true)));

  return row ?? null;
}

export async function findActiveUserIdsByRoles(
  tx: Tx,
  roleNames: readonly AppRole[],
): Promise<number[]> {
  if (roleNames.length === 0) {
    return [];
  }

  const rows = await tx
    .select({ userId: users.userId })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(and(inArray(roles.roleName, [...roleNames]), eq(users.isActive, true)));

  return rows.map((row) => row.userId);
}

export async function findUsers(tx: Tx): Promise<UserDirectoryRow[]> {
  return tx
    .select({
      userId: users.userId,
      fullName: users.fullName,
      email: users.email,
      role: roles.roleName,
      isActive: users.isActive,
      approverId: users.approverId,
      approverName: assignedApprover.fullName,
    })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .leftJoin(assignedApprover, eq(assignedApprover.userId, users.approverId))
    .orderBy(asc(users.fullName));
}

/** Names for a known set of users, so a batch view avoids one query per row. */
export async function findUserNamesByIds(
  tx: Tx,
  userIds: readonly number[],
): Promise<{ userId: number; fullName: string }[]> {
  const ids = [...new Set(userIds)];

  if (ids.length === 0) {
    return [];
  }

  return tx
    .select({ userId: users.userId, fullName: users.fullName })
    .from(users)
    .where(inArray(users.userId, ids));
}

export type UserManagementState = {
  userId: number;
  role: AppRole;
  approverId: number | null;
  isActive: boolean;
};

export async function lockUsersForManagement(
  tx: Tx,
  userIds: readonly number[],
): Promise<UserManagementState[]> {
  const ids = [...new Set(userIds)].sort((a, b) => a - b);

  if (ids.length === 0) {
    return [];
  }

  return tx
    .select({
      userId: users.userId,
      role: roles.roleName,
      approverId: users.approverId,
      isActive: users.isActive,
    })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(inArray(users.userId, ids))
    .orderBy(asc(users.userId))
    .for("update");
}

export async function countAssignedUsers(tx: Tx, approverId: number): Promise<number> {
  const [result] = await tx
    .select({ assignedCount: count() })
    .from(users)
    .where(eq(users.approverId, approverId));

  return result.assignedCount;
}

export async function updateUserApprover(
  tx: Tx,
  userId: number,
  approverId: number | null,
): Promise<void> {
  await tx.update(users).set({ approverId }).where(eq(users.userId, userId));
}

export async function updateUserActive(
  tx: Tx,
  userId: number,
  isActive: boolean,
): Promise<void> {
  await tx.update(users).set({ isActive }).where(eq(users.userId, userId));
}
