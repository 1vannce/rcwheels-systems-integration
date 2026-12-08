import "server-only";

import { desc, eq } from "drizzle-orm";

import type { Tx } from "@/db";
import { auditLog, users } from "@/db/schema";

export type LatestAuditRow = {
  auditId: number;
  entityType: string;
  entityId: number;
  action: string;
  occurredAt: Date;
  actorName: string | null;
};

/** Read-only query for the System Administrator dashboard's informational audit panel. */
export async function findLatestAuditEntries(tx: Tx, limit: number): Promise<LatestAuditRow[]> {
  return tx
    .select({
      auditId: auditLog.auditId,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      action: auditLog.action,
      occurredAt: auditLog.occurredAt,
      actorName: users.fullName,
    })
    .from(auditLog)
    .leftJoin(users, eq(auditLog.actorUserId, users.userId))
    .orderBy(desc(auditLog.occurredAt), desc(auditLog.auditId))
    .limit(limit);
}
