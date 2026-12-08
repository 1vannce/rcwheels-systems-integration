import "server-only";

import { desc, eq, inArray, sql } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  acknowledgementReceipts,
  dispatches,
  dispatchLines,
  requisitionLines,
  requisitions,
  users,
} from "@/db/schema";

import type { RequisitionDto } from "../types/requisition.dto";

// Read-only projections for the shared form register and related-forms tables.
// They return every status, unlike the queue readers, and hold no business
// rules: the service applies record access (FORMS_ACCESS plan section 4.2).

/** A requisition header plus its line count, for one register row. */
export type RequisitionFormHeader = RequisitionDto & { lineCount: number };

/** One acknowledgement receipt with the fields its register row needs. */
export type AcknowledgementReceiptFormHeader = {
  acknowledgementReceiptId: number;
  requisitionId: number;
  requisitionSubmittedAt: Date;
  preparedBy: number;
  preparedByName: string;
  preparedAt: Date;
  signedAt: Date | null;
  dispatchStatus: string;
  submittedBy: number;
  requestedForUserId: number | null;
  lineCount: number;
};

/** Headers for a known set of ids, so batch visibility is one query. */
export async function findRequisitionFormHeadersByIds(
  tx: Tx,
  requisitionIds: readonly number[],
): Promise<RequisitionFormHeader[]> {
  const ids = [...new Set(requisitionIds)];

  if (ids.length === 0) {
    return [];
  }

  return tx
    .select({
      requisitionId: requisitions.requisitionId,
      submittedBy: requisitions.submittedBy,
      requestedForUserId: requisitions.requestedForUserId,
      submittedByName: users.fullName,
      approverId: users.approverId,
      requesterName: requisitions.requesterName,
      submittedAt: requisitions.submittedAt,
      isUrgent: requisitions.isUrgent,
      purpose: requisitions.purpose,
      deliveryDate: requisitions.deliveryDate,
      deliveryLocation: requisitions.deliveryLocation,
      status: requisitions.status,
      lineCount: sql<number>`(
        select count(*)::int
        from ${requisitionLines}
        where ${requisitionLines.requisitionId} = ${requisitions.requisitionId}
      )`,
    })
    .from(requisitions)
    .innerJoin(users, eq(users.userId, requisitions.submittedBy))
    .where(inArray(requisitions.requisitionId, ids));
}

/**
 * Acknowledgement receipts across every status, newest first. Passing a
 * requisition id narrows it to that request's chain.
 */
export async function findAcknowledgementReceiptFormHeaders(
  tx: Tx,
  options: { requisitionId?: number; limit: number },
): Promise<AcknowledgementReceiptFormHeader[]> {
  const condition =
    options.requisitionId === undefined
      ? undefined
      : eq(dispatches.requisitionId, options.requisitionId);

  return tx
    .select({
      acknowledgementReceiptId: acknowledgementReceipts.acknowledgementReceiptId,
      requisitionId: dispatches.requisitionId,
      requisitionSubmittedAt: requisitions.submittedAt,
      preparedBy: acknowledgementReceipts.preparedBy,
      preparedByName: users.fullName,
      preparedAt: acknowledgementReceipts.preparedAt,
      signedAt: acknowledgementReceipts.signedAt,
      dispatchStatus: dispatches.status,
      submittedBy: requisitions.submittedBy,
      requestedForUserId: requisitions.requestedForUserId,
      lineCount: sql<number>`(
        select count(*)::int
        from ${dispatchLines}
        where ${dispatchLines.dispatchId} = ${dispatches.dispatchId}
      )`,
    })
    .from(acknowledgementReceipts)
    .innerJoin(dispatches, eq(dispatches.dispatchId, acknowledgementReceipts.dispatchId))
    .innerJoin(requisitions, eq(requisitions.requisitionId, dispatches.requisitionId))
    .innerJoin(users, eq(users.userId, acknowledgementReceipts.preparedBy))
    .where(condition)
    .orderBy(
      desc(acknowledgementReceipts.preparedAt),
      desc(acknowledgementReceipts.acknowledgementReceiptId),
    )
    .limit(options.limit);
}
