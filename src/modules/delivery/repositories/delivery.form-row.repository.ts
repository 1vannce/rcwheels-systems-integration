import "server-only";

import { desc, eq, inArray, sql } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  dispatchLines,
  items,
  purchaseOrders,
  requisitionLines,
  requisitions,
  returnLines,
  returns,
  supplierReceiptLines,
  supplierReceipts,
  suppliers,
  users,
} from "@/db/schema";

// Read-only projections for the shared form register and related-forms
// tables. They return every status, not just the queue's current work, and
// carry the anchors the service uses to apply the access matrix
// (FORMS_ACCESS plan section 4).

/** One recorded supplier receipt with the fields its register row needs. */
export type SupplierReceiptFormHeader = {
  supplierReceiptId: number;
  purchaseOrderId: number;
  supplierName: string;
  deliveryReceiptNo: string;
  receivedBy: number;
  receivedByName: string;
  receivedAt: Date;
  signedAt: Date | null;
  lineCount: number;
};

/** One return document with its lines aggregated for a single register row. */
export type ReturnFormHeader = {
  returnId: number;
  internalDiscrepancyId: number;
  requisitionId: number;
  requisitionSubmittedAt: Date;
  receivedBy: number;
  receivedByName: string;
  returnedAt: Date;
  itemCodes: string;
  itemNames: string;
  units: string;
  returnedQty: string;
  lineCount: number;
  pendingInspectionCount: number;
};

/**
 * Supplier receipts across every status, newest first. PO ids narrow it before
 * the cap; an empty list returns none.
 */
export async function findSupplierReceiptFormHeaders(
  tx: Tx,
  options: { purchaseOrderIds?: readonly number[]; limit: number },
): Promise<SupplierReceiptFormHeader[]> {
  if (options.purchaseOrderIds?.length === 0) {
    return [];
  }

  return tx
    .select({
      supplierReceiptId: supplierReceipts.supplierReceiptId,
      purchaseOrderId: supplierReceipts.purchaseOrderId,
      supplierName: suppliers.supplierName,
      deliveryReceiptNo: supplierReceipts.deliveryReceiptNo,
      receivedBy: supplierReceipts.receivedBy,
      receivedByName: users.fullName,
      receivedAt: supplierReceipts.receivedAt,
      signedAt: supplierReceipts.signedAt,
      lineCount: sql<number>`(
        select count(*)::int
        from ${supplierReceiptLines}
        where ${supplierReceiptLines.supplierReceiptId} = ${supplierReceipts.supplierReceiptId}
      )`,
    })
    .from(supplierReceipts)
    .innerJoin(purchaseOrders, eq(purchaseOrders.purchaseOrderId, supplierReceipts.purchaseOrderId))
    .innerJoin(suppliers, eq(suppliers.supplierId, purchaseOrders.supplierId))
    .innerJoin(users, eq(users.userId, supplierReceipts.receivedBy))
    .where(
      options.purchaseOrderIds === undefined
        ? undefined
        : inArray(supplierReceipts.purchaseOrderId, [...new Set(options.purchaseOrderIds)]),
    )
    .orderBy(desc(supplierReceipts.receivedAt), desc(supplierReceipts.supplierReceiptId))
    .limit(options.limit);
}

/**
 * Returns across every inspection state, one row per return document, newest
 * first. Request ids narrow it before the cap; an empty list returns none.
 */
export async function findReturnFormHeaders(
  tx: Tx,
  options: { requisitionIds?: readonly number[]; limit: number },
): Promise<ReturnFormHeader[]> {
  if (options.requisitionIds?.length === 0) {
    return [];
  }

  const condition =
    options.requisitionIds === undefined
      ? undefined
      : inArray(requisitions.requisitionId, [...new Set(options.requisitionIds)]);

  return tx
    .select({
      returnId: returns.returnId,
      internalDiscrepancyId: returns.internalDiscrepancyId,
      requisitionId: requisitions.requisitionId,
      requisitionSubmittedAt: requisitions.submittedAt,
      receivedBy: returns.receivedBy,
      receivedByName: users.fullName,
      returnedAt: returns.returnedAt,
      itemCodes: sql<string>`string_agg(distinct ${items.itemCode}, ', ')`,
      itemNames: sql<string>`string_agg(distinct ${items.itemName}, ', ')`,
      units: sql<string>`string_agg(distinct ${items.unit}, ', ')`,
      returnedQty: sql<string>`sum(${returnLines.returnedQty})::numeric(14, 3)`,
      lineCount: sql<number>`count(*)::int`,
      pendingInspectionCount: sql<number>`count(*) filter (where ${returnLines.inspectedAt} is null)::int`,
    })
    .from(returns)
    .innerJoin(returnLines, eq(returnLines.returnId, returns.returnId))
    .innerJoin(dispatchLines, eq(dispatchLines.dispatchLineId, returnLines.dispatchLineId))
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, dispatchLines.requisitionLineId),
    )
    .innerJoin(requisitions, eq(requisitions.requisitionId, requisitionLines.requisitionId))
    .innerJoin(items, eq(items.itemId, requisitionLines.itemId))
    .innerJoin(users, eq(users.userId, returns.receivedBy))
    .where(condition)
    .groupBy(
      returns.returnId,
      returns.internalDiscrepancyId,
      requisitions.requisitionId,
      requisitions.submittedAt,
      returns.receivedBy,
      users.fullName,
      returns.returnedAt,
    )
    .orderBy(desc(returns.returnedAt), desc(returns.returnId))
    .limit(options.limit);
}
