import "server-only";

import { db } from "@/db";
import { type AppUser } from "@/modules/core";
import { compareQuantities } from "@/modules/inventory";

import {
  findPurchaseOrderById,
  findPurchaseOrders,
  isPurchaseOrderCurrentVersionApproved,
} from "../repositories/purchase-order.repository";
import {
  findOpenPurchaseRequisitionLinesForOrder,
  findPurchaseRequisitionLinesForOrder,
  findPurchaseRequisitionSummary,
} from "../repositories/purchase-requisition.repository";
import { findQuoteForPo, findLatestQuotePerSupplier } from "../repositories/supplier-quote.repository";
import { findSuppliers } from "../repositories/supplier.repository";
import type {
  PurchaseOrderDto,
  PurchaseOrderEditContextDto,
  PurchaseOrderFormContextDto,
} from "../types/purchasing.dto";

const OPEN_PURCHASE_ORDER_STATUSES = [
  "pending_approval",
  "for_revision",
  "approved",
  "placed",
  "partially_received",
] as const;

/** POs whose commitments are still open after Accounting approval. */
const OPEN_COMMITMENT_PURCHASE_ORDER_STATUSES = [
  "approved",
  "placed",
  "partially_received",
] as const;

const PURCHASE_ORDER_LIST_LIMIT = 100;

/** Active POs for the Purchasing Staff list, newest first. */
export async function listPurchaseOrdersService(
  actor: AppUser,
): Promise<PurchaseOrderDto[]> {
  if (actor.role !== "purchasing_staff") {
    return [];
  }

  return findPurchaseOrders(db, {
    statuses: OPEN_PURCHASE_ORDER_STATUSES,
    limit: PURCHASE_ORDER_LIST_LIMIT,
  });
}

/** POs waiting for Accounting's budget decision. */
export async function listPendingPurchaseOrdersService(
  actor: AppUser,
): Promise<PurchaseOrderDto[]> {
  if (actor.role !== "accounting_associate" && actor.role !== "system_administrator") {
    return [];
  }

  return findPurchaseOrders(db, {
    statuses: ["pending_approval"],
    limit: PURCHASE_ORDER_LIST_LIMIT,
  });
}

/**
 * Approved, placed, and partially received POs for the open PO follow-up.
 * Accounting uses it to see committed and outstanding value; Purchasing Staff
 * use it to follow up deliveries.
 */
export async function listOpenPurchaseOrdersService(
  actor: AppUser,
): Promise<PurchaseOrderDto[]> {
  if (
    actor.role !== "purchasing_staff" &&
    actor.role !== "accounting_associate" &&
    actor.role !== "system_administrator"
  ) {
    return [];
  }

  return findPurchaseOrders(db, {
    statuses: OPEN_COMMITMENT_PURCHASE_ORDER_STATUSES,
    limit: PURCHASE_ORDER_LIST_LIMIT,
  });
}

/**
 * Connector E handoff: placed POs waiting in the Supplier Receiving queue.
 * This only reads the queue; it never posts stock.
 */
export async function listPurchaseOrdersForReceivingService(
  actor: AppUser,
): Promise<PurchaseOrderDto[]> {
  if (
    actor.role !== "inventory_custodian" &&
    actor.role !== "delivery_operations" &&
    actor.role !== "system_administrator"
  ) {
    return [];
  }

  return findPurchaseOrders(db, {
    statuses: ["placed", "partially_received"],
    limit: PURCHASE_ORDER_LIST_LIMIT,
  });
}

/**
 * POs the Custodian can report a supplier problem against (BR-SR-07). Goods can
 * be disputed on a PO that was placed with the supplier, including one that has
 * already closed: damage can be found after the last delivery.
 */
export async function listPurchaseOrdersForDiscrepancyService(
  actor: AppUser,
): Promise<PurchaseOrderDto[]> {
  if (actor.role !== "inventory_custodian" && actor.role !== "system_administrator") {
    return [];
  }

  return findPurchaseOrders(db, {
    statuses: ["placed", "partially_received", "closed"],
    limit: PURCHASE_ORDER_LIST_LIMIT,
  });
}

/**
 * The source PR, remaining PR lines, and supplier choices for preparing a PO.
 * When `quoteId` is supplied, the form opens pre-filled from that quote and
 * returns null if the quote is missing, belongs to another PR, or has no line
 * with remaining demand.
 */
export async function getPurchaseOrderFormContextService(
  actor: AppUser,
  purchaseRequisitionId: number,
  quoteId?: number | null,
): Promise<PurchaseOrderFormContextDto | null> {
  if (actor.role !== "purchasing_staff") {
    return null;
  }

  const [summary, lines, suppliers, quote] = await Promise.all([
    findPurchaseRequisitionSummary(db, purchaseRequisitionId),
    findOpenPurchaseRequisitionLinesForOrder(db, purchaseRequisitionId),
    findSuppliers(db),
    quoteId === undefined || quoteId === null
      ? Promise.resolve(null)
      : findQuoteForPo(db, quoteId),
  ]);

  if (!summary || summary.status !== "open") {
    return null;
  }

  const openLines = lines.filter(
    (line) => compareQuantities(line.remainingQty, "0") > 0,
  );

  if (quoteId !== undefined && quoteId !== null) {
    if (!quote || quote.purchaseRequisitionId !== purchaseRequisitionId) {
      return null;
    }

    const openLinesById = new Map(
      openLines.map((line) => [line.purchaseRequisitionLineId, line]),
    );
    const prefillLines = quote.lines
      .map((quoteLine) => {
        const source = openLinesById.get(
          quoteLine.purchaseRequisitionLineId,
        );

        if (!source) {
          return null;
        }

        return {
          purchaseRequisitionLineId: quoteLine.purchaseRequisitionLineId,
          orderedQty:
            compareQuantities(quoteLine.quotedQty, source.remainingQty) <= 0
              ? quoteLine.quotedQty
              : source.remainingQty,
          unitPrice: quoteLine.unitPrice,
        };
      })
      .filter((line): line is NonNullable<typeof line> => line !== null);

    if (prefillLines.length === 0) {
      return null;
    }

    return {
      purchaseRequisition: summary,
      lines: openLines,
      suppliers,
      quote: {
        quoteId: quote.quoteId,
        versionNo: quote.versionNo,
        supplierId: quote.supplierId,
        deliveryTerms: quote.deliveryTerms,
        deliveryFee: quote.deliveryFee,
        discount: quote.discount,
        lines: prefillLines,
      },
    };
  }

  return {
    purchaseRequisition: summary,
    lines: openLines,
    suppliers,
    quote: null,
  };
}

/**
 * The stored PO, its source quantities excluding its own allocation, and the
 * suppliers available for a revision.
 */
export async function getPurchaseOrderEditContextService(
  actor: AppUser,
  purchaseOrderId: number,
): Promise<PurchaseOrderEditContextDto | null> {
  if (actor.role !== "purchasing_staff") {
    return null;
  }

  const order = await findPurchaseOrderById(db, purchaseOrderId);

  if (!order) {
    return null;
  }

  const purchaseRequisitionId =
    order.lines.find((line) => line.purchaseRequisitionId !== null)
      ?.purchaseRequisitionId ?? null;
  const [sourceLines, suppliers, quotes] = await Promise.all([
    purchaseRequisitionId === null
      ? Promise.resolve([])
      : findPurchaseRequisitionLinesForOrder(db, purchaseRequisitionId, {
          excludePurchaseOrderId: purchaseOrderId,
          requireOpen: false,
        }),
    findSuppliers(db),
    purchaseRequisitionId === null
      ? Promise.resolve([])
      : findLatestQuotePerSupplier(db, purchaseRequisitionId),
  ]);

  const canPlace = await isPurchaseOrderCurrentVersionApproved(db, purchaseOrderId);

  return {
    order,
    sourceLines,
    suppliers,
    quotes,
    canEdit: order.status === "for_revision" || order.status === "approved",
    canPlace,
    canDiscard:
      order.status === "pending_approval" || order.status === "for_revision",
  };
}
