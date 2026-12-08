import "server-only";

import { and, asc, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Tx } from "@/db";
import {
  acknowledgementReceipts,
  dispatches,
  dispatchLines,
  items,
  requisitionLines,
  requisitions,
  returnLines,
  users,
} from "@/db/schema";

import type { RequisitionDto, RequisitionStatus } from "../types/requisition.dto";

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

/** One dispatch line on the printable acknowledgement receipt. */
export type AcknowledgementReceiptPrintLine = {
  dispatchLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  sentQty: string;
  acceptedQty: string;
  returnedQty: string;
};

/** One acknowledgement receipt with everything its printable sheet needs. */
export type AcknowledgementReceiptPrintHeader = {
  acknowledgementReceiptId: number;
  requisitionId: number;
  requisitionSubmittedAt: Date;
  deliveryPersonnel: string;
  dispatchStatus: string;
  preparedByName: string;
  preparedAt: Date;
  signedByName: string | null;
  signedAt: Date | null;
  lines: AcknowledgementReceiptPrintLine[];
};

/**
 * The requests a viewer without oversight may reach, as query filters: their
 * own, the ones their approver link covers, some statuses, and ids another
 * module vouched for. The service builds it from the access rule; the query
 * only applies it, so the row cap counts readable rows only.
 */
export type RequisitionFormScope = {
  userId: number;
  statuses: readonly RequisitionStatus[];
  requisitionIds: readonly number[];
};

const submitter = alias(users, "form_submitter");

function scopeCondition(scope: RequisitionFormScope | null): SQL | undefined {
  if (scope === null) {
    return undefined;
  }

  const conditions: SQL[] = [
    eq(requisitions.submittedBy, scope.userId),
    eq(requisitions.requestedForUserId, scope.userId),
    eq(submitter.approverId, scope.userId),
  ];

  if (scope.statuses.length > 0) {
    conditions.push(inArray(requisitions.status, [...scope.statuses]));
  }

  if (scope.requisitionIds.length > 0) {
    conditions.push(inArray(requisitions.requisitionId, [...new Set(scope.requisitionIds)]));
  }

  return or(...conditions);
}

function selectRequisitionFormHeaders(tx: Tx) {
  return tx
    .select({
      requisitionId: requisitions.requisitionId,
      submittedBy: requisitions.submittedBy,
      requestedForUserId: requisitions.requestedForUserId,
      submittedByName: submitter.fullName,
      approverId: submitter.approverId,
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
    .innerJoin(submitter, eq(submitter.userId, requisitions.submittedBy));
}

/** Headers for a known set of ids, so batch visibility is one query. */
export async function findRequisitionFormHeadersByIds(
  tx: Tx,
  requisitionIds: readonly number[],
): Promise<RequisitionFormHeader[]> {
  const ids = [...new Set(requisitionIds)];

  if (ids.length === 0) {
    return [];
  }

  return selectRequisitionFormHeaders(tx).where(inArray(requisitions.requisitionId, ids));
}

/** Requests within the scope (every request when null), newest first. */
export async function findRequisitionFormHeaders(
  tx: Tx,
  options: { scope: RequisitionFormScope | null; limit: number },
): Promise<RequisitionFormHeader[]> {
  return selectRequisitionFormHeaders(tx)
    .where(scopeCondition(options.scope))
    .orderBy(desc(requisitions.submittedAt), desc(requisitions.requisitionId))
    .limit(options.limit);
}

/** Every request id within the scope, uncapped, for other modules' filters. */
export async function findRequisitionIdsInScope(
  tx: Tx,
  scope: RequisitionFormScope,
): Promise<number[]> {
  const rows = await tx
    .select({ requisitionId: requisitions.requisitionId })
    .from(requisitions)
    .innerJoin(submitter, eq(submitter.userId, requisitions.submittedBy))
    .where(scopeCondition(scope));

  return rows.map((row) => row.requisitionId);
}

/**
 * Acknowledgement receipts across every status, newest first. A requisition id
 * narrows it to that request's chain; a scope keeps only readable requests.
 */
export async function findAcknowledgementReceiptFormHeaders(
  tx: Tx,
  options: { requisitionId?: number; scope?: RequisitionFormScope | null; limit: number },
): Promise<AcknowledgementReceiptFormHeader[]> {
  const conditions: SQL[] = [];

  if (options.requisitionId !== undefined) {
    conditions.push(eq(dispatches.requisitionId, options.requisitionId));
  }

  const scoped = scopeCondition(options.scope ?? null);

  if (scoped) {
    conditions.push(scoped);
  }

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
    .innerJoin(submitter, eq(submitter.userId, requisitions.submittedBy))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      desc(acknowledgementReceipts.preparedAt),
      desc(acknowledgementReceipts.acknowledgementReceiptId),
    )
    .limit(options.limit);
}

/** One acknowledgement receipt with its dispatch lines, for printing. */
export async function findAcknowledgementReceiptPrintHeader(
  tx: Tx,
  acknowledgementReceiptId: number,
): Promise<AcknowledgementReceiptPrintHeader | null> {
  const signer = alias(users, "ar_signer");

  const [header] = await tx
    .select({
      acknowledgementReceiptId: acknowledgementReceipts.acknowledgementReceiptId,
      requisitionId: dispatches.requisitionId,
      requisitionSubmittedAt: requisitions.submittedAt,
      deliveryPersonnel: dispatches.deliveryPersonnel,
      dispatchStatus: dispatches.status,
      preparedByName: users.fullName,
      preparedAt: acknowledgementReceipts.preparedAt,
      signedByName: signer.fullName,
      signedAt: acknowledgementReceipts.signedAt,
    })
    .from(acknowledgementReceipts)
    .innerJoin(dispatches, eq(dispatches.dispatchId, acknowledgementReceipts.dispatchId))
    .innerJoin(requisitions, eq(requisitions.requisitionId, dispatches.requisitionId))
    .innerJoin(users, eq(users.userId, acknowledgementReceipts.preparedBy))
    .leftJoin(signer, eq(signer.userId, acknowledgementReceipts.signedBy))
    .where(
      eq(
        acknowledgementReceipts.acknowledgementReceiptId,
        acknowledgementReceiptId,
      ),
    );

  if (!header) {
    return null;
  }

  const lines = await tx
    .select({
      dispatchLineId: dispatchLines.dispatchLineId,
      itemCode: items.itemCode,
      itemName: items.itemName,
      unit: items.unit,
      sentQty: dispatchLines.sentQty,
      acceptedQty: dispatchLines.acceptedQty,
      returnedQty: sql<string>`coalesce((
        select sum(${returnLines.returnedQty})
        from ${returnLines}
        where ${returnLines.dispatchLineId} = ${dispatchLines.dispatchLineId}
      ), 0)::numeric(14, 3)`,
    })
    .from(dispatchLines)
    .innerJoin(
      acknowledgementReceipts,
      eq(acknowledgementReceipts.dispatchId, dispatchLines.dispatchId),
    )
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, dispatchLines.requisitionLineId),
    )
    .innerJoin(items, eq(items.itemId, requisitionLines.itemId))
    .where(
      eq(
        acknowledgementReceipts.acknowledgementReceiptId,
        acknowledgementReceiptId,
      ),
    )
    .orderBy(asc(dispatchLines.dispatchLineId));

  return { ...header, lines };
}

/** The request an acknowledgement receipt belongs to, for the linked-read check. */
export async function findAcknowledgementReceiptRequisitionId(
  tx: Tx,
  acknowledgementReceiptId: number,
): Promise<number | null> {
  const [row] = await tx
    .select({ requisitionId: dispatches.requisitionId })
    .from(acknowledgementReceipts)
    .innerJoin(dispatches, eq(dispatches.dispatchId, acknowledgementReceipts.dispatchId))
    .where(
      eq(
        acknowledgementReceipts.acknowledgementReceiptId,
        acknowledgementReceiptId,
      ),
    );

  return row?.requisitionId ?? null;
}
