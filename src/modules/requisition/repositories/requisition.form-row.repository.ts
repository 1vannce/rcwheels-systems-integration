import "server-only";

import { asc, desc, eq, inArray, sql } from "drizzle-orm";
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
