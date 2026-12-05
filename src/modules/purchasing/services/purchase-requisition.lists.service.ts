import "server-only";

import { db } from "@/db";
import { type AppUser } from "@/modules/core";
import { compareQuantities } from "@/modules/inventory";
import { getRequisitionDetailService } from "@/modules/requisition";

import {
  findAllocatedPurchaseQuantities,
  findOpenPurchaseRequisitionForRequisition,
  findOpenPurchaseRequisitionLines,
  findOpenPurchaseRequisitions,
  findPurchaseRequisitionById,
} from "../repositories/purchase-requisition.repository";
import {
  findLatestQuotePerSupplier,
  findQuoteUsageForPr,
} from "../repositories/supplier-quote.repository";
import type {
  PurchaseRequisitionDto,
  PurchaseRequisitionWorkspaceDto,
  PurchaseRequestContextDto,
} from "../types/purchasing.dto";
import { calculateUncoveredShortfall } from "./purchase-requisition.shortfall";
import { listSupplierEvaluationsService } from "./supplier.service";

const ZERO = "0.000";
const PURCHASE_REQUISITION_LIST_LIMIT = 100;

/** Open shortage and reorder PRs, oldest first. */
export async function listOpenPurchaseRequisitionsService(): Promise<PurchaseRequisitionDto[]> {
  return findOpenPurchaseRequisitions(db, PURCHASE_REQUISITION_LIST_LIMIT);
}

/**
 * The Custodian's view of what still needs buying on one request. A line is
 * actionable only when it has uncovered need, no available stock to reserve
 * first, and no open PR already covering it.
 */
export async function getPurchaseRequestContextService(
  actor: AppUser,
  requisitionId: number,
): Promise<PurchaseRequestContextDto> {
  const empty: PurchaseRequestContextDto = {
    canCreate: false,
    openPurchaseRequisition: null,
    lines: [],
  };

  if (actor.role !== "inventory_custodian") {
    return empty;
  }

  const detail = await getRequisitionDetailService(actor, requisitionId);

  if (!detail || detail.requisition.status !== "awaiting_stock") {
    return empty;
  }

  const lineIds = detail.lines.map((line) => line.requisitionLineId);
  const [allocated, openLines, openPr] = await Promise.all([
    findAllocatedPurchaseQuantities(db, lineIds),
    findOpenPurchaseRequisitionLines(db, lineIds),
    findOpenPurchaseRequisitionForRequisition(db, requisitionId),
  ]);
  const allocatedByLine = new Map(
    allocated.map((row) => [row.requisitionLineId, row.allocatedQty]),
  );
  const openPrByLine = new Map(
    openLines.map((row) => [row.requisitionLineId, row.purchaseRequisitionId]),
  );

  const lines = detail.lines.map((line) => {
    const allocatedPoQty = allocatedByLine.get(line.requisitionLineId) ?? ZERO;
    const uncoveredQty = calculateUncoveredShortfall(
      line.reservableQty,
      allocatedPoQty,
    );

    return {
      requisitionLineId: line.requisitionLineId,
      itemId: line.itemId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      needQty: line.reservableQty,
      allocatedPoQty,
      uncoveredQty,
      availableQty: line.availableStock,
      openPurchaseRequisitionId: openPrByLine.get(line.requisitionLineId) ?? null,
    };
  });

  const canCreate = lines.some(
    (line) =>
      compareQuantities(line.uncoveredQty, ZERO) > 0 &&
      compareQuantities(line.availableQty, ZERO) <= 0 &&
      line.openPurchaseRequisitionId === null,
  );

  return {
    canCreate,
    openPurchaseRequisition: openPr,
    lines,
  };
}

/**
 * The Purchasing Staff workspace for one PR: header, lines, latest quotes,
 * supplier metrics, and any POs already prepared from quotes. System
 * administrators can view it but cannot record quotes.
 */
export async function getPurchaseRequisitionWorkspaceService(
  actor: AppUser,
  purchaseRequisitionId: number,
): Promise<PurchaseRequisitionWorkspaceDto | null> {
  if (
    actor.role !== "purchasing_staff" &&
    actor.role !== "system_administrator"
  ) {
    return null;
  }

  const [purchaseRequisition, quotes, suppliers, quoteUsage] =
    await Promise.all([
      findPurchaseRequisitionById(db, purchaseRequisitionId),
      findLatestQuotePerSupplier(db, purchaseRequisitionId),
      listSupplierEvaluationsService(actor),
      findQuoteUsageForPr(db, purchaseRequisitionId),
    ]);

  if (!purchaseRequisition) {
    return null;
  }

  return {
    purchaseRequisition,
    quotes,
    suppliers,
    quoteUsage,
    canManageQuotes:
      actor.role === "purchasing_staff" && purchaseRequisition.status === "open",
  };
}
