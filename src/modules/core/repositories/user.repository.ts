import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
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
