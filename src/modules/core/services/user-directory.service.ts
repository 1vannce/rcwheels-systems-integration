import "server-only";

import { db } from "@/db";

import { findUsers } from "../repositories/user.repository";
import type { AppUser, UserDirectoryRow } from "../types/user.type";
import { authorizeRole } from "./authorization.service";

export async function listUsersService(actor: AppUser): Promise<UserDirectoryRow[]> {
  await authorizeRole(actor, ["system_administrator"], "users.list");

  return findUsers(db);
}
