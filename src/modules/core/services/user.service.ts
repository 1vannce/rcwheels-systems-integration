import "server-only";

import { db } from "@/db";

import { findUserNamesByIds } from "../repositories/user.repository";

/** Names for a known set of users, for a batch screen that shows owners. */
export async function listUserNamesService(
  userIds: readonly number[],
): Promise<{ userId: number; fullName: string }[]> {
  return findUserNamesByIds(db, userIds);
}
