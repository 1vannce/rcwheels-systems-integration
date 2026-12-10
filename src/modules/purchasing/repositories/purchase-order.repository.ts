import "server-only";

import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Tx } from "@/db";
import {
  items,
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  supplierReceiptLines,
  suppliers,
  users,
} from "@/db/schema";

import type {
  PurchaseOrderDetailDto,
  PurchaseOrderDto,
  PurchaseOrderLineDto,
  PurchaseOrderRevisionDto,
  PurchaseOrderStatus,
} from "../types/purchasing.dto";

const approver = alias(users, "purchase_order_approver");
const canceller = alias(users, "purchase_order_canceller");
const revisionReviewer = alias(users, "purchase_order_revision_reviewer");

const purchaseOrderColumns = {
  purchaseOrderId: purchaseOrders.purchaseOrderId,
  supplierId: purchaseOrders.supplierId,
  supplierName: suppliers.supplierName,
  preparedBy: purchaseOrders.preparedBy,
  preparedByName: users.fullName,
  approvedBy: purchaseOrders.approvedBy,
  approvedByName: approver.fullName,
  orderedAt: purchaseOrders.orderedAt,
  approvedAt: purchaseOrders.approvedAt,
  status: purchaseOrders.status,
  currentVersion: purchaseOrders.currentVersion,
  deliveryTerms: purchaseOrders.deliveryTerms,
  deliveryFee: purchaseOrders.deliveryFee,
  discount: purchaseOrders.discount,
  supplierConfirmedAt: purchaseOrders.supplierConfirmedAt,
  cancelledBy: purchaseOrders.cancelledBy,
  cancelledByName: canceller.fullName,
  cancelledAt: purchaseOrders.cancelledAt,
  cancellationReason: purchaseOrders.cancellationReason,
};

/** Accepted quantity from supplier receipts. */
const acceptedQtyForLine = sql<string>`coalesce((
  select sum(${supplierReceiptLines.acceptedQty})
  from ${supplierReceiptLines}
  where ${supplierReceiptLines.purchaseOrderLineId} = ${purchaseOrderLines.purchaseOrderLineId}
), 0)::numeric(14, 3)`;

const outstandingQtyForLine = sql<string>`greatest(
  ${purchaseOrderLines.orderedQty}
  - ${purchaseOrderLines.cancelledQty}
  - ${acceptedQtyForLine},
  0
)::numeric(14, 3)`;

/** Line projection shared by the single-PO and multi-PO readers. */
const purchaseOrderLineColumns = {
  purchaseOrderLineId: purchaseOrderLines.purchaseOrderLineId,
  purchaseOrderId: purchaseOrderLines.purchaseOrderId,
  purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
  purchaseRequisitionLineId: purchaseOrderLines.purchaseRequisitionLineId,
  requisitionLineId: purchaseRequisitionLines.requisitionLineId,
  itemId: items.itemId,
  itemCode: items.itemCode,
  itemName: items.itemName,
  unit: items.unit,
  orderedQty: purchaseOrderLines.orderedQty,
  unitPrice: purchaseOrderLines.unitPrice,
  cancelledQty: purchaseOrderLines.cancelledQty,
  acceptedQty: acceptedQtyForLine,
  outstandingQty: outstandingQtyForLine,
};

/**
 * Reads the PO header under a row lock so Accounting cannot approve and return
 * the same version at the same time.
 */
export async function lockPurchaseOrder(
  tx: Tx,
  purchaseOrderId: number,
): Promise<{
  purchaseOrderId: number;
  supplierId: number;
  preparedBy: number;
  approvedBy: number | null;
  status: PurchaseOrderStatus;
  currentVersion: number;
  cancelledAt: Date | null;
} | null> {
  const [row] = await tx
    .select({
      purchaseOrderId: purchaseOrders.purchaseOrderId,
      supplierId: purchaseOrders.supplierId,
      preparedBy: purchaseOrders.preparedBy,
      approvedBy: purchaseOrders.approvedBy,
      status: purchaseOrders.status,
      currentVersion: purchaseOrders.currentVersion,
      cancelledAt: purchaseOrders.cancelledAt,
    })
    .from(purchaseOrders)
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId))
    .for("update");

  return row ?? null;
}

/** Marks the current PO version approved by Accounting. */
export async function markPurchaseOrderApproved(
  tx: Tx,
  purchaseOrderId: number,
  approvedBy: number,
  approvedAt: Date,
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({
      status: "approved",
      approvedBy,
      approvedAt,
    })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/** Marks an approved PO as placed with the supplier. */
export async function markPurchaseOrderPlaced(
  tx: Tx,
  purchaseOrderId: number,
  orderedAt: Date,
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({ status: "placed", orderedAt })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/** Moves a PO to Partially Received or Closed after a supplier receipt. */
export async function setPurchaseOrderReceivingStatus(
  tx: Tx,
  purchaseOrderId: number,
  status: "partially_received" | "closed",
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({ status })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/**
 * Replaces the cancelled quantity on each selected line. The caller passes
 * lines whose remaining balance is above zero, so this is a one-time increase.
 */
export async function setPurchaseOrderLineCancelledQuantities(
  tx: Tx,
  purchaseOrderId: number,
  lines: readonly { purchaseOrderLineId: number; cancelledQty: string }[],
): Promise<void> {
  for (const line of lines) {
    await tx
      .update(purchaseOrderLines)
      .set({ cancelledQty: line.cancelledQty })
      .where(
        and(
          eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId),
          eq(purchaseOrderLines.purchaseOrderLineId, line.purchaseOrderLineId),
        ),
      );
  }
}

/**
 * Records Accounting's cancellation on the header and sets the terminal status.
 * A partially received PO becomes closed so its accepted quantity still counts
 * toward PR coverage; an unreceived PO becomes cancelled.
 */
export async function markPurchaseOrderBalanceCancelled(
  tx: Tx,
  input: {
    purchaseOrderId: number;
    cancelledBy: number;
    cancelledAt: Date;
    cancellationReason: string;
    status: "closed" | "cancelled";
  },
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({
      status: input.status,
      cancelledBy: input.cancelledBy,
      cancelledAt: input.cancelledAt,
      cancellationReason: input.cancellationReason,
    })
    .where(eq(purchaseOrders.purchaseOrderId, input.purchaseOrderId));
}

/** Marks an unapproved PO draft as cancelled so its lines stop allocating demand. */
export async function discardPurchaseOrderDraft(
  tx: Tx,
  purchaseOrderId: number,
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({ status: "cancelled" })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/** Marks the current PO version returned for revision and clears approval. */
export async function markPurchaseOrderForRevision(
  tx: Tx,
  purchaseOrderId: number,
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({
      status: "for_revision",
      approvedBy: null,
      approvedAt: null,
    })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/**
 * Records Accounting's review on one version. The snapshot itself is never
 * rewritten; only the review metadata on that version changes.
 */
export async function reviewPurchaseOrderRevision(
  tx: Tx,
  input: {
    purchaseOrderId: number;
    versionNo: number;
    reviewedBy: number;
    budgetOk: boolean;
    reviewReason: string | null;
    reviewedAt: Date;
  },
): Promise<boolean> {
  const rows = await tx
    .update(purchaseOrderRevisions)
    .set({
      reviewedBy: input.reviewedBy,
      budgetOk: input.budgetOk,
      reviewReason: input.reviewReason,
      reviewedAt: input.reviewedAt,
    })
    .where(
      and(
        eq(purchaseOrderRevisions.purchaseOrderId, input.purchaseOrderId),
        eq(purchaseOrderRevisions.versionNo, input.versionNo),
      ),
    )
    .returning({ revisionId: purchaseOrderRevisions.revisionId });

  return rows.length > 0;
}

/** Inserts a pending PO header and returns its new ID. */
export async function insertPurchaseOrder(
  tx: Tx,
  input: {
    supplierId: number;
    preparedBy: number;
    deliveryTerms: string | null;
    deliveryFee?: string;
    discount?: string;
  },
): Promise<number> {
  const [row] = await tx
    .insert(purchaseOrders)
    .values({
      supplierId: input.supplierId,
      preparedBy: input.preparedBy,
      deliveryTerms: input.deliveryTerms,
      deliveryFee: input.deliveryFee ?? "0.00",
      discount: input.discount ?? "0.00",
      status: "pending_approval",
      currentVersion: 1,
    })
    .returning({ purchaseOrderId: purchaseOrders.purchaseOrderId });

  return row.purchaseOrderId;
}

/** Inserts the lines of a PO draft. */
export async function insertPurchaseOrderLines(
  tx: Tx,
  purchaseOrderId: number,
  lines: readonly {
    purchaseRequisitionLineId: number;
    orderedQty: string;
    unitPrice: string;
  }[],
): Promise<{ purchaseOrderLineId: number; purchaseRequisitionLineId: number }[]> {
  if (lines.length === 0) {
    return [];
  }

  return tx
    .insert(purchaseOrderLines)
    .values(
      lines.map((line) => ({
        purchaseOrderId,
        purchaseRequisitionLineId: line.purchaseRequisitionLineId,
        orderedQty: line.orderedQty,
        unitPrice: line.unitPrice,
      })),
    )
    .returning({
      purchaseOrderLineId: purchaseOrderLines.purchaseOrderLineId,
      purchaseRequisitionLineId: purchaseOrderLines.purchaseRequisitionLineId,
    });
}

/** Stores one immutable PO version snapshot. */
export async function insertPurchaseOrderRevision(
  tx: Tx,
  input: {
    purchaseOrderId: number;
    versionNo: number;
    changedBy: number;
    sourceQuoteId?: number | null;
    snapshot: string;
  },
): Promise<number> {
  const [row] = await tx
    .insert(purchaseOrderRevisions)
    .values(input)
    .returning({ revisionId: purchaseOrderRevisions.revisionId });

  return row.revisionId;
}

/** Replaces the lines of an editable PO after the revision is validated. */
export async function deletePurchaseOrderLines(
  tx: Tx,
  purchaseOrderId: number,
): Promise<void> {
  await tx
    .delete(purchaseOrderLines)
    .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId));
}

/** Stores a new PO version and sends it back to Accounting. */
export async function resetPurchaseOrderForReview(
  tx: Tx,
  purchaseOrderId: number,
  input: {
    supplierId: number;
    deliveryTerms: string | null;
    deliveryFee: string;
    discount: string;
    newVersion: number;
  },
): Promise<void> {
  await tx
    .update(purchaseOrders)
    .set({
      supplierId: input.supplierId,
      deliveryTerms: input.deliveryTerms,
      deliveryFee: input.deliveryFee,
      discount: input.discount,
      status: "pending_approval",
      currentVersion: input.newVersion,
      approvedBy: null,
      approvedAt: null,
    })
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
}

/**
 * Placement guard: the PO is approved and the approved revision is the current
 * version. Step 7 uses this before placing an order.
 */
export async function isPurchaseOrderCurrentVersionApproved(
  tx: Tx,
  purchaseOrderId: number,
): Promise<boolean> {
  const [row] = await tx
    .select({
      status: purchaseOrders.status,
      budgetOk: purchaseOrderRevisions.budgetOk,
      reviewedAt: purchaseOrderRevisions.reviewedAt,
    })
    .from(purchaseOrders)
    .leftJoin(
      purchaseOrderRevisions,
      and(
        eq(purchaseOrderRevisions.purchaseOrderId, purchaseOrders.purchaseOrderId),
        eq(purchaseOrderRevisions.versionNo, purchaseOrders.currentVersion),
      ),
    )
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId))
    .limit(1);

  return Boolean(
    row && row.status === "approved" && row.budgetOk === true && row.reviewedAt !== null,
  );
}

/**
 * Shared line query: PO lines with their PR line, requisition line, and item.
 * Callers choose the filter; ordering stays stable for display and tests.
 */
async function selectPurchaseOrderLines(
  tx: Tx,
  condition: SQL,
): Promise<PurchaseOrderLineDto[]> {
  return tx
    .select(purchaseOrderLineColumns)
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(items, eq(items.itemId, purchaseRequisitionLines.itemId))
    .where(condition)
    .orderBy(asc(purchaseOrderLines.purchaseOrderLineId));
}

/** Every line of one PO, in creation order. */
export async function findPurchaseOrderLines(
  tx: Tx,
  purchaseOrderId: number,
): Promise<PurchaseOrderLineDto[]> {
  return selectPurchaseOrderLines(
    tx,
    eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId),
  );
}

/** Lines for several POs in one query, so a list screen does not run one read per PO. */
async function findPurchaseOrderLinesFor(
  tx: Tx,
  purchaseOrderIds: readonly number[],
): Promise<PurchaseOrderLineDto[]> {
  if (purchaseOrderIds.length === 0) {
    return [];
  }

  return selectPurchaseOrderLines(
    tx,
    inArray(purchaseOrderLines.purchaseOrderId, [...purchaseOrderIds]),
  );
}

/** Every stored version of one PO, oldest first. */
async function findPurchaseOrderRevisions(
  tx: Tx,
  purchaseOrderId: number,
): Promise<PurchaseOrderRevisionDto[]> {
  return tx
    .select({
      revisionId: purchaseOrderRevisions.revisionId,
      purchaseOrderId: purchaseOrderRevisions.purchaseOrderId,
      versionNo: purchaseOrderRevisions.versionNo,
      changedBy: purchaseOrderRevisions.changedBy,
      changedByName: users.fullName,
      reviewedBy: purchaseOrderRevisions.reviewedBy,
      reviewedByName: revisionReviewer.fullName,
      budgetOk: purchaseOrderRevisions.budgetOk,
      reviewReason: purchaseOrderRevisions.reviewReason,
      snapshot: purchaseOrderRevisions.snapshot,
      sourceQuoteId: purchaseOrderRevisions.sourceQuoteId,
      createdAt: purchaseOrderRevisions.createdAt,
      reviewedAt: purchaseOrderRevisions.reviewedAt,
    })
    .from(purchaseOrderRevisions)
    .innerJoin(users, eq(users.userId, purchaseOrderRevisions.changedBy))
    .leftJoin(revisionReviewer, eq(revisionReviewer.userId, purchaseOrderRevisions.reviewedBy))
    .where(eq(purchaseOrderRevisions.purchaseOrderId, purchaseOrderId))
    .orderBy(asc(purchaseOrderRevisions.versionNo));
}

/**
 * Base header read with supplier and user names resolved. Shared by the detail
 * and list readers so their joins cannot drift apart.
 */
function selectPurchaseOrderHeaders(tx: Tx) {
  return tx
    .select(purchaseOrderColumns)
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.supplierId, purchaseOrders.supplierId))
    .innerJoin(users, eq(users.userId, purchaseOrders.preparedBy))
    .leftJoin(approver, eq(approver.userId, purchaseOrders.approvedBy))
    .leftJoin(canceller, eq(canceller.userId, purchaseOrders.cancelledBy));
}

/** One PO with its lines and revision history, or null when missing. */
export async function findPurchaseOrderById(
  tx: Tx,
  purchaseOrderId: number,
): Promise<PurchaseOrderDetailDto | null> {
  const [header] = await selectPurchaseOrderHeaders(tx)
    .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId))
    .limit(1);

  if (!header) {
    return null;
  }

  const lines = await findPurchaseOrderLines(tx, purchaseOrderId);
  const revisions = await findPurchaseOrderRevisions(tx, purchaseOrderId);

  return { ...header, lines, revisions };
}

/** POs for a purchasing screen, newest first. Optionally filtered by status. */
export async function findPurchaseOrders(
  tx: Tx,
  options: {
    statuses?: readonly PurchaseOrderStatus[];
    /** Only these POs; an empty list returns none. */
    purchaseOrderIds?: readonly number[];
    limit: number;
  },
): Promise<PurchaseOrderDto[]> {
  const conditions =
    options.statuses && options.statuses.length > 0
      ? [inArray(purchaseOrders.status, [...options.statuses])]
      : [];

  if (options.purchaseOrderIds !== undefined) {
    if (options.purchaseOrderIds.length === 0) {
      return [];
    }

    conditions.push(
      inArray(purchaseOrders.purchaseOrderId, [...new Set(options.purchaseOrderIds)]),
    );
  }

  const headers = await selectPurchaseOrderHeaders(tx)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(purchaseOrders.purchaseOrderId))
    .limit(options.limit);

  if (headers.length === 0) {
    return [];
  }

  const lines = await findPurchaseOrderLinesFor(
    tx,
    headers.map((header) => header.purchaseOrderId),
  );
  const linesByPo = new Map<number, PurchaseOrderLineDto[]>();

  for (const line of lines) {
    const list = linesByPo.get(line.purchaseOrderId) ?? [];
    list.push(line);
    linesByPo.set(line.purchaseOrderId, list);
  }

  return headers.map((header) => ({
    ...header,
    lines: linesByPo.get(header.purchaseOrderId) ?? [],
  }));
}
