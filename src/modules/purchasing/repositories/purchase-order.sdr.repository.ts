import "server-only";

import { and, asc, eq } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  items,
  purchaseOrderLines,
  purchaseRequisitionLines,
  supplierCommitments,
  supplierDiscrepancies,
} from "@/db/schema";

import type { PurchaseOrderSdrCancelRequestDto } from "../types/purchasing.dto";

/**
 * Agreed supplier cancellation requests on one PO's lines.
 *
 * Purchasing Staff agree the SDR action, but only Accounting can cancel the
 * PO balance (BR-SR-08, BR-PU-11). This is a schema-level read of the delivery
 * records so the Accounting review page can show the context without importing
 * another module's repository.
 */
export async function findOpenSdrCancelRequests(
  tx: Tx,
  purchaseOrderId: number,
): Promise<PurchaseOrderSdrCancelRequestDto[]> {
  return tx
    .select({
      supplierDiscrepancyId: supplierDiscrepancies.supplierDiscrepancyId,
      purchaseOrderLineId: supplierDiscrepancies.purchaseOrderLineId,
      itemCode: items.itemCode,
      itemName: items.itemName,
      affectedQty: supplierDiscrepancies.affectedQty,
      committedQty: supplierCommitments.committedQty,
      problem: supplierDiscrepancies.problem,
      commitmentStatus: supplierCommitments.status,
      expectedDeliveryDate: supplierCommitments.expectedDeliveryDate,
    })
    .from(supplierDiscrepancies)
    .innerJoin(
      purchaseOrderLines,
      eq(
        purchaseOrderLines.purchaseOrderLineId,
        supplierDiscrepancies.purchaseOrderLineId,
      ),
    )
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(items, eq(items.itemId, purchaseRequisitionLines.itemId))
    .innerJoin(
      supplierCommitments,
      eq(
        supplierCommitments.supplierDiscrepancyId,
        supplierDiscrepancies.supplierDiscrepancyId,
      ),
    )
    .where(
      and(
        eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId),
        eq(supplierDiscrepancies.status, "agreed"),
        eq(supplierCommitments.agreedAction, "cancel"),
      ),
    )
    .orderBy(
      asc(supplierDiscrepancies.supplierDiscrepancyId),
      asc(supplierCommitments.commitmentId),
    );
}
