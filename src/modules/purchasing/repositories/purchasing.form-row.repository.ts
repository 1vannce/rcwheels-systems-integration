import "server-only";

import { asc, eq, inArray, min } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseRequisitionLines,
  requisitionLines,
} from "@/db/schema";

import {
  findPurchaseOrderById,
  findPurchaseOrders,
} from "./purchase-order.repository";
import { findPurchaseRequisitions } from "./purchase-requisition.repository";
import type {
  PurchaseOrderDetailDto,
  PurchaseOrderDto,
  PurchaseRequisitionDto,
} from "../types/purchasing.dto";

// Read-only projections for the shared form register and related-forms tables.
// They return every status and carry the source requisition ids the service
// needs to apply the anchor rule (FORMS_ACCESS plan section 4).

/** PRs across every status, newest first. */
export async function findPurchaseRequisitionsForForms(
  tx: Tx,
  limit: number,
): Promise<PurchaseRequisitionDto[]> {
  return findPurchaseRequisitions(tx, { newestFirst: true, limit });
}

/** POs across every status, newest first, with the earliest version time. */
export async function findPurchaseOrdersForForms(
  tx: Tx,
  limit: number,
): Promise<(PurchaseOrderDto & { preparedAt: Date })[]> {
  const orders = await findPurchaseOrders(tx, { limit });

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
    .where(inArray(purchaseOrderLines.purchaseOrderId, ids));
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
