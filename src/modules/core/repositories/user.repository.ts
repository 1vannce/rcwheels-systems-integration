import "server-only";

import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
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

export async function findUserByEmail(
  tx: Tx,
  email: string,
): Promise<{ userId: number } | null> {
  const [row] = await tx
    .select({ userId: users.userId })
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);

  return row ?? null;
}

export async function findRoleIdByName(
  tx: Tx,
  roleName: AppRole,
): Promise<number | null> {
  const [row] = await tx
    .select({ roleId: roles.roleId })
    .from(roles)
    .where(eq(roles.roleName, roleName))
    .limit(1);

  return row?.roleId ?? null;
}

export async function insertUserAccount(
  tx: Tx,
  account: {
    authUserId: string;
    email: string;
    fullName: string;
    roleId: number;
    isMechanic: boolean;
    approverId: number | null;
  },
): Promise<number | null> {
  const [row] = await tx
    .insert(users)
    .values({
      authUserId: account.authUserId,
      email: account.email,
      fullName: account.fullName,
      roleId: account.roleId,
      isMechanic: account.isMechanic,
      approverId: account.approverId,
      isActive: true,
    })
    .returning({ userId: users.userId });

  return row?.userId ?? null;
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
  authUserId: string;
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
      authUserId: users.authUserId,
      role: roles.roleName,
      approverId: users.approverId,
      isActive: users.isActive,
    })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(inArray(users.userId, ids))
    .orderBy(asc(users.userId))
    // Lock only the user rows. A bare FOR UPDATE on this join would also lock
    // the shared role rows, so two management events on different users could
    // deadlock on a role row, and inserts that reference a role would wait.
    .for("update", { of: users });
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

export async function updateUserRole(
  tx: Tx,
  userId: number,
  roleId: number,
): Promise<void> {
  await tx.update(users).set({ roleId }).where(eq(users.userId, userId));
}

export async function updateUserActive(
  tx: Tx,
  userId: number,
  isActive: boolean,
): Promise<void> {
  await tx.update(users).set({ isActive }).where(eq(users.userId, userId));
}
