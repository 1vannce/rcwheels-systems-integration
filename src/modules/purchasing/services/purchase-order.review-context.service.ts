import "server-only";

import { db } from "@/db";
import type { AppUser } from "@/modules/core";

import { findPurchaseOrderById } from "../repositories/purchase-order.repository";
import { findOpenSdrCancelRequests } from "../repositories/purchase-order.sdr.repository";
import { findPurchaseRequisitionSummary } from "../repositories/purchase-requisition.repository";
import {
  findLatestQuotePerSupplier,
  findQuoteForPo,
} from "../repositories/supplier-quote.repository";
import { findSupplierById } from "../repositories/supplier.repository";
import type { PurchaseOrderReviewContextDto } from "../types/purchasing.dto";
import { diffPurchaseOrderSnapshots } from "../utils/purchase-order-snapshot-diff.util";
import { tryParsePurchaseOrderSnapshot } from "../utils/purchase-order-snapshot.util";
import { buildSupplierEvaluations } from "./supplier.service";

/**
 * Accounting's read model for one PO: header, lines, revisions, supplier,
 * source PR, and the change from the previous version. Returning null for
 * another role keeps the server check in one place.
 */
export async function getPurchaseOrderReviewContextService(
  actor: AppUser,
  purchaseOrderId: number,
): Promise<PurchaseOrderReviewContextDto | null> {
  if (
    actor.role !== "accounting_associate" &&
    actor.role !== "system_administrator"
  ) {
    return null;
  }

  const order = await findPurchaseOrderById(db, purchaseOrderId);

  if (!order) {
    return null;
  }

  const purchaseRequisitionId =
    order.lines.find((line) => line.purchaseRequisitionId !== null)
      ?.purchaseRequisitionId ?? null;
  const currentRevision =
    order.revisions.find(
      (revision) => revision.versionNo === order.currentVersion,
    ) ?? null;
  const sourceQuoteId = currentRevision?.sourceQuoteId ?? null;
  const [
    supplier,
    sourcePurchaseRequisition,
    cancelRequests,
    quotes,
    sourceQuote,
    evaluations,
  ] = await Promise.all([
    findSupplierById(db, order.supplierId),
    purchaseRequisitionId === null
      ? Promise.resolve(null)
      : findPurchaseRequisitionSummary(db, purchaseRequisitionId),
    findOpenSdrCancelRequests(db, order.purchaseOrderId),
    purchaseRequisitionId === null
      ? Promise.resolve([])
      : findLatestQuotePerSupplier(db, purchaseRequisitionId),
    sourceQuoteId === null
      ? Promise.resolve(null)
      : findQuoteForPo(db, sourceQuoteId),
    purchaseRequisitionId === null
      ? Promise.resolve([])
      : buildSupplierEvaluations(db),
  ]);

  const quoteSupplierIds = new Set([
    ...quotes.map((quote) => quote.supplierId),
    ...(sourceQuote ? [sourceQuote.supplierId] : []),
  ]);
  const quoteSuppliers = evaluations.filter((evaluation) =>
    quoteSupplierIds.has(evaluation.supplierId),
  );

  const previousRevision =
    order.revisions.find(
      (revision) => revision.versionNo === order.currentVersion - 1,
    ) ?? null;

  const currentSnapshot = currentRevision
    ? tryParsePurchaseOrderSnapshot(currentRevision.snapshot)
    : null;
  const previousSnapshot = previousRevision
    ? tryParsePurchaseOrderSnapshot(previousRevision.snapshot)
    : null;

  return {
    order,
    supplier,
    sourcePurchaseRequisition,
    cancelRequests,
    versionDiff:
      currentSnapshot && previousSnapshot
        ? diffPurchaseOrderSnapshots(previousSnapshot, currentSnapshot)
        : null,
    snapshotUnavailable: !currentSnapshot,
    quoteComparison:
      purchaseRequisitionId === null
        ? null
        : {
            quotes,
            sourceQuote,
            suppliers: quoteSuppliers,
          },
  };
}
