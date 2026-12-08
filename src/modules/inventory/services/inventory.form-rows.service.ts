import "server-only";

import type { AppUser, ExceptionRow, FormRow } from "@/modules/core";

import { formatAdjustmentNumber, formatSalesDeductionNumber } from "../utils/form-number.util";
import { compareQuantities, formatQuantity } from "./quantity.service";
import { listAdjustments } from "./adjustment.service";
import { listItemsWithStock } from "./item.service";
import { listLowStockItems } from "./low-stock.service";
import { listSalesDeductions } from "./sales-deduction.service";
import type { SalesDeduction, StockAdjustment } from "../types/stock.type";

// Read-only form rows for stock adjustments and sales deductions, plus the
// inventory categories of the exceptions work list. Inventory may import core
// only, so these rows stay inventory-owned (FORMS_ACCESS plan section 4.4).

const INVENTORY_ROLES = new Set([
  "inventory_custodian",
  "inventory_manager",
  "system_administrator",
]);

/** Sales deductions are visible to the Custodian and the administrator only. */
const SALES_DEDUCTION_ROLES = new Set(["inventory_custodian", "system_administrator"]);

const ZERO = "0.000";

const adjustmentStatusLabels: Record<StockAdjustment["status"], string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
};

const adjustmentStatusTones: Record<StockAdjustment["status"], FormRow["statusTone"]> = {
  pending: "waiting",
  approved: "done",
  rejected: "closed",
};

/** The sales reference is the first segment of `sales:<reference>:<item id>`. */
function salesReference(eventKey: string): string {
  return eventKey.replace(/^sales:/, "").replace(/:\d+$/, "");
}

export function toStockAdjustmentFormRow(adjustment: StockAdjustment): FormRow {
  return {
    key: `stock_adjustment:${adjustment.adjustmentId}`,
    formType: "stock_adjustment",
    reference: formatAdjustmentNumber(adjustment.adjustmentId),
    title: `${adjustment.itemCode} ${adjustment.itemName}`,
    module: "Inventory",
    sourceReference: null,
    sourceHref: null,
    ownerName: adjustment.countedByName,
    participantUserIds: [adjustment.countedById],
    occurredAt: adjustment.countedAt,
    statusLabel: adjustmentStatusLabels[adjustment.status],
    statusTone: adjustmentStatusTones[adjustment.status],
    quantitySummary: `${formatQuantity(adjustment.countedQty)} ${adjustment.unit} counted`,
    valueCents: null,
    href: "/inventory/adjustments",
    printHref: null,
    waitingForRoles: adjustment.status === "pending" ? ["inventory_manager"] : [],
    anchorRequisitionId: null,
    anchorPurchaseOrderId: null,
  };
}

export function toSalesDeductionFormRow(deduction: SalesDeduction): FormRow {
  const reference = salesReference(deduction.eventKey);

  return {
    key: `sales_deduction:${deduction.movementId}`,
    formType: "sales_deduction",
    reference: formatSalesDeductionNumber(deduction.movementId),
    title: `${deduction.itemCode} ${deduction.itemName}`,
    module: "Inventory",
    sourceReference: reference,
    sourceHref: null,
    ownerName: "Inventory",
    participantUserIds: [],
    occurredAt: deduction.postedAt,
    statusLabel: deduction.reversedByMovementId === null ? "Posted" : "Reversed",
    statusTone: deduction.reversedByMovementId === null ? "done" : "closed",
    quantitySummary: `${formatQuantity(deduction.quantity)} ${deduction.unit}`,
    valueCents: null,
    href: "/inventory/sales-deductions",
    printHref: null,
    waitingForRoles: [],
    anchorRequisitionId: null,
    anchorPurchaseOrderId: null,
  };
}

/** Adjustment and sales-deduction rows the actor may read. */
export async function listInventoryFormRowsService(actor: AppUser): Promise<FormRow[]> {
  if (!INVENTORY_ROLES.has(actor.role)) {
    return [];
  }

  const [adjustments, deductions] = await Promise.all([
    listAdjustments(),
    SALES_DEDUCTION_ROLES.has(actor.role)
      ? listSalesDeductions()
      : Promise.resolve([]),
  ]);

  return [
    ...adjustments.map(toStockAdjustmentFormRow),
    ...deductions.map(toSalesDeductionFormRow),
  ];
}

/**
 * Low stock, incomplete balances, and pending counts for the inventory roles.
 *
 * Low stock and incomplete balances are detected on read, so their
 * `occurredAt` is the read time; pending counts keep the time they were
 * recorded. The exceptions screen renders the age from that value.
 */
export async function listInventoryExceptionRowsService(
  actor: AppUser,
): Promise<ExceptionRow[]> {
  if (!INVENTORY_ROLES.has(actor.role)) {
    return [];
  }

  const [lowStock, items, adjustments] = await Promise.all([
    listLowStockItems(),
    listItemsWithStock(),
    listAdjustments(),
  ]);

  const detectedAt = new Date();

  const lowStockRows: ExceptionRow[] = lowStock.map((item) => ({
    key: `low_stock:${item.itemId}`,
    category: "low_stock",
    severity: compareQuantities(item.available, ZERO) <= 0 ? "high" : "medium",
    title: `Low stock: ${item.itemName}`,
    reference: item.itemCode,
    detail: `${formatQuantity(item.available)} ${item.unit} available against a reorder point of ${formatQuantity(item.reorderPoint)}.`,
    ownerName: "Inventory",
    occurredAt: detectedAt,
    href: "/inventory/low-stock",
    anchorRequisitionId: null,
    anchorPurchaseOrderId: null,
  }));

  const incompleteRows: ExceptionRow[] = items
    .filter((item) => item.isIncomplete)
    .map((item) => ({
      key: `incomplete_stock_balance:${item.itemId}`,
      category: "incomplete_stock_balance",
      severity: "high",
      title: `Count needed: ${item.itemName}`,
      reference: item.itemCode,
      detail: `${formatQuantity(item.available)} ${item.unit} available; a late sale flagged this balance incomplete.`,
      ownerName: "Inventory",
      occurredAt: detectedAt,
      href: `/inventory/items/${item.itemId}`,
      anchorRequisitionId: null,
      anchorPurchaseOrderId: null,
    }));

  const pendingRows: ExceptionRow[] = adjustments
    .filter((adjustment) => adjustment.status === "pending")
    .map((adjustment) => ({
      key: `pending_stock_adjustment:${adjustment.adjustmentId}`,
      category: "pending_stock_adjustment",
      severity: "medium",
      title: `Stock count for ${adjustment.itemName}`,
      reference: formatAdjustmentNumber(adjustment.adjustmentId),
      detail: `Counted ${formatQuantity(adjustment.countedQty)} ${adjustment.unit} against ${formatQuantity(adjustment.recordedQty)} recorded.`,
      ownerName: adjustment.countedByName,
      occurredAt: adjustment.countedAt,
      href: "/inventory/adjustments",
      anchorRequisitionId: null,
      anchorPurchaseOrderId: null,
    }));

  return [...lowStockRows, ...incompleteRows, ...pendingRows];
}
