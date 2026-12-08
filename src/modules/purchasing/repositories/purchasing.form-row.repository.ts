import "server-only";

import { and, asc, eq, inArray, min, sql, type SQL } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  requisitionLines,
  supplierReceiptLines,
} from "@/db/schema";

import {
  findPurchaseOrderById,
  findPurchaseOrders,
} from "./purchase-order.repository";
import { findPurchaseRequisitions } from "./purchase-requisition.repository";
import type {
  PurchaseOrderDetailDto,
  PurchaseOrderDto,
  PurchaseOrderStatus,
  PurchaseRequisitionDto,
} from "../types/purchasing.dto";

// Read-only projections for the shared form register and related-forms tables.
// They return every status and carry the source requisition ids the service
// needs to apply the anchor rule (FORMS_ACCESS plan section 4).

/** PRs across every status, newest first; ids narrow it before the cap. */
export async function findPurchaseRequisitionsForForms(
  tx: Tx,
  options: { purchaseRequisitionIds?: readonly number[]; limit: number },
): Promise<PurchaseRequisitionDto[]> {
  return findPurchaseRequisitions(tx, {
    purchaseRequisitionIds: options.purchaseRequisitionIds,
    newestFirst: true,
    limit: options.limit,
  });
}

/**
 * POs across every status, newest first, with the earliest version time. Ids
 * narrow it before the cap.
 */
export async function findPurchaseOrdersForForms(
  tx: Tx,
  options: { purchaseOrderIds?: readonly number[]; limit: number },
): Promise<(PurchaseOrderDto & { preparedAt: Date })[]> {
  const orders = await findPurchaseOrders(tx, {
    purchaseOrderIds: options.purchaseOrderIds,
    limit: options.limit,
  });

  if (orders.length === 0) {
    return [];
  }

  const dates = await findPurchaseOrderVersionDates(
    tx,
    orders.map((order) => order.purchaseOrderId),
  );

  return orders.map((order) => ({
    ...order,
    preparedAt: dates.get(order.purchaseOrderId) ?? new Date(0),
  }));
}

/** One PO for the related-forms chain, with the earliest version time. */
export async function findPurchaseOrderForForm(
  tx: Tx,
  purchaseOrderId: number,
): Promise<(PurchaseOrderDetailDto & { preparedAt: Date }) | null> {
  const order = await findPurchaseOrderById(tx, purchaseOrderId);

  if (!order) {
    return null;
  }

  const dates = await findPurchaseOrderVersionDates(tx, [purchaseOrderId]);

  return {
    ...order,
    preparedAt: dates.get(purchaseOrderId) ?? new Date(0),
  };
}

/** The earliest stored version time per PO, used as its creation time. */
async function findPurchaseOrderVersionDates(
  tx: Tx,
  purchaseOrderIds: readonly number[],
): Promise<Map<number, Date>> {
  const ids = [...new Set(purchaseOrderIds)];

  if (ids.length === 0) {
    return new Map();
  }

  const rows = await tx
    .select({
      purchaseOrderId: purchaseOrderRevisions.purchaseOrderId,
      createdAt: min(purchaseOrderRevisions.createdAt),
    })
    .from(purchaseOrderRevisions)
    .where(inArray(purchaseOrderRevisions.purchaseOrderId, ids))
    .groupBy(purchaseOrderRevisions.purchaseOrderId);

  return new Map(
    rows
      .filter(
        (row): row is { purchaseOrderId: number; createdAt: Date } =>
          row.createdAt instanceof Date,
      )
      .map((row) => [row.purchaseOrderId, row.createdAt]),
  );
}

/** Source requisition ids for a set of POs, through the PR line each PO line answers. */
export async function findPurchaseOrderSourceRequisitionIds(
  tx: Tx,
  purchaseOrderIds: readonly number[],
): Promise<{ purchaseOrderId: number; requisitionId: number }[]> {
  const ids = [...new Set(purchaseOrderIds)];

  if (ids.length === 0) {
    return [];
  }

  return tx
    .selectDistinct({
      purchaseOrderId: purchaseOrderLines.purchaseOrderId,
      requisitionId: requisitionLines.requisitionId,
    })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(inArray(purchaseOrderLines.purchaseOrderId, ids))
    // Lowest request id first, so "the first source RF" is the same everywhere.
    .orderBy(asc(purchaseOrderLines.purchaseOrderId), asc(requisitionLines.requisitionId));
}

/** PR ids that carry a line from this request. */
export async function findPurchaseRequisitionIdsForRequisition(
  tx: Tx,
  requisitionId: number,
): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(eq(requisitionLines.requisitionId, requisitionId))
    .orderBy(asc(purchaseRequisitionLines.purchaseRequisitionId));

  return rows.map((row) => row.purchaseRequisitionId);
}

/** PO ids whose lines answer a line from this request. */
export async function findPurchaseOrderIdsForRequisition(
  tx: Tx,
  requisitionId: number,
): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ purchaseOrderId: purchaseOrderLines.purchaseOrderId })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(eq(requisitionLines.requisitionId, requisitionId))
    .orderBy(asc(purchaseOrderLines.purchaseOrderId));

  return rows.map((row) => row.purchaseOrderId);
}

/** PR ids a PO was prepared from. */
export async function findSourcePurchaseRequisitionIdsForOrder(
  tx: Tx,
  purchaseOrderId: number,
): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId));

  return rows.map((row) => row.purchaseRequisitionId);
}

/** Requisitions that have at least one PR line linked to them. */
export async function findRequisitionIdsWithPurchaseLinks(
  tx: Tx,
  requisitionIds: readonly number[],
): Promise<Set<number>> {
  const ids = [...new Set(requisitionIds)];

  if (ids.length === 0) {
    return new Set();
  }

  const rows = await tx
    .selectDistinct({ requisitionId: requisitionLines.requisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(inArray(requisitionLines.requisitionId, ids));

  return new Set(rows.map((row) => row.requisitionId));
}

/** Every requisition that has at least one linked PR line. */
export async function findAllRequisitionIdsWithPurchaseLinks(
  tx: Tx,
): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ requisitionId: requisitionLines.requisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .orderBy(asc(requisitionLines.requisitionId));

  return rows.map((row) => row.requisitionId);
}

/**
 * PR ids carrying a line from any of these requests. Null means any request,
 * which leaves out reorder PRs that have no request line.
 */
export async function findPurchaseRequisitionIdsForRequisitions(
  tx: Tx,
  requisitionIds: readonly number[] | null,
): Promise<number[]> {
  if (requisitionIds !== null && requisitionIds.length === 0) {
    return [];
  }

  const rows = await tx
    .selectDistinct({ purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(
      requisitionIds === null
        ? undefined
        : inArray(requisitionLines.requisitionId, [...new Set(requisitionIds)]),
    );

  return rows.map((row) => row.purchaseRequisitionId);
}

/** PO ids answering a line from any of these requests (null: any request). */
export async function findPurchaseOrderIdsForRequisitions(
  tx: Tx,
  requisitionIds: readonly number[] | null,
): Promise<number[]> {
  if (requisitionIds !== null && requisitionIds.length === 0) {
    return [];
  }

  const rows = await tx
    .selectDistinct({ purchaseOrderId: purchaseOrderLines.purchaseOrderId })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(
      requisitionIds === null
        ? undefined
        : inArray(requisitionLines.requisitionId, [...new Set(requisitionIds)]),
    );

  return rows.map((row) => row.purchaseOrderId);
}

/** PO ids in these statuses, and the PR ids those POs were prepared from. */
export async function findPurchaseIdsForOrderStatuses(
  tx: Tx,
  statuses: readonly PurchaseOrderStatus[],
): Promise<{ purchaseOrderIds: number[]; purchaseRequisitionIds: number[] }> {
  const rows = await tx
    .selectDistinct({
      purchaseOrderId: purchaseOrders.purchaseOrderId,
      purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
    })
    .from(purchaseOrders)
    .leftJoin(
      purchaseOrderLines,
      eq(purchaseOrderLines.purchaseOrderId, purchaseOrders.purchaseOrderId),
    )
    .leftJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .where(inArray(purchaseOrders.status, [...statuses]));

  return {
    purchaseOrderIds: [...new Set(rows.map((row) => row.purchaseOrderId))],
    purchaseRequisitionIds: [
      ...new Set(
        rows
          .map((row) => row.purchaseRequisitionId)
          .filter((id): id is number => id !== null),
      ),
    ],
  };
}

/** Ordered and accepted quantity per request, across non-cancelled POs. */
export async function findPurchaseTotalsByRequisition(
  tx: Tx,
  requisitionIds: readonly number[] | null,
): Promise<{ requisitionId: number; orderedQty: string; acceptedQty: string }[]> {
  if (requisitionIds !== null && requisitionIds.length === 0) {
    return [];
  }

  const conditions: SQL[] = [sql`${purchaseOrders.status} <> 'cancelled'`];

  if (requisitionIds !== null) {
    conditions.push(inArray(requisitionLines.requisitionId, [...new Set(requisitionIds)]));
  }

  const acceptedQty = sql`coalesce((
    select sum(${supplierReceiptLines.acceptedQty})
    from ${supplierReceiptLines}
    where ${supplierReceiptLines.purchaseOrderLineId} = ${purchaseOrderLines.purchaseOrderLineId}
  ), 0)`;

  return tx
    .select({
      requisitionId: requisitionLines.requisitionId,
      orderedQty: sql<string>`sum(greatest(
        ${purchaseOrderLines.orderedQty} - ${purchaseOrderLines.cancelledQty},
        0
      ))::numeric(14, 3)`,
      acceptedQty: sql<string>`sum(${acceptedQty})::numeric(14, 3)`,
    })
    .from(purchaseOrderLines)
    .innerJoin(purchaseOrders, eq(purchaseOrders.purchaseOrderId, purchaseOrderLines.purchaseOrderId))
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .where(and(...conditions))
    .groupBy(requisitionLines.requisitionId);
}
