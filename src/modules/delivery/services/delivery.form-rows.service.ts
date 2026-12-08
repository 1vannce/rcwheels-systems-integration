import "server-only";

import { db } from "@/db";
import type { AppRole, AppUser, FormRow } from "@/modules/core";
import {
  canReadRequisitionsThroughPurchaseService,
  canViewPurchaseOrdersService,
  formatPoNumber,
  listPurchaseOrderRequisitionLinksService,
} from "@/modules/purchasing";
import {
  canViewRequisitionsService,
  formatRfNumber,
  listAcknowledgementReceiptAnchorsService,
  listAcknowledgementReceiptFormRowsService,
} from "@/modules/requisition";

import {
  findReturnFormHeaders,
  findSupplierReceiptFormHeaders,
  type ReturnFormHeader,
  type SupplierReceiptFormHeader,
} from "../repositories/delivery.form-row.repository";
import { findDiscrepancies } from "../repositories/delivery.repository";
import { findSupplierDiscrepancies } from "../repositories/supplier-discrepancy.repository";
import type { InternalDiscrepancy } from "../types/delivery.type";
import type {
  RequesterDiscrepancyPrintDto,
  SupplierDiscrepancyPrintDto,
} from "../types/delivery.print.type";
import type {
  SupplierDiscrepancy,
  SupplierDiscrepancyStatus,
} from "../types/supplier-discrepancy.type";
import { formatSdrNumber, formatRdrNumber } from "../utils/discrepancy-number.util";
import { formatQuantity } from "../utils/quantity.util";
import { formatSupplierReceiptNumber } from "../utils/receipt-number.util";
import { formatReturnNumber } from "../utils/return-number.util";
import { toDiscrepancies } from "./discrepancy.service";

// Read-only form rows for supplier receipts, SDRs, RDRs, acknowledgement
// receipts, and returns. Delivery may import purchasing, requisition, and
// inventory, so it composes the cross-module rows here and applies the anchor
// rule from FORMS_ACCESS plan section 4.2.

const FORM_ROW_LIMIT = 100;

/** Roles that already work receipts and supplier discrepancies. */
const RECEIPT_AND_SDR_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "inventory_manager",
  "purchasing_staff",
  "accounting_associate",
  "delivery_operations",
  "system_administrator",
]);

/** Roles that already work returns and requester discrepancies. */
const RETURN_AND_RDR_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "inventory_manager",
  "delivery_operations",
  "system_administrator",
]);

const supplierDiscrepancyStatusLabels: Record<SupplierDiscrepancyStatus, string> = {
  open: "Open",
  agreed: "Agreed",
  resolved: "Resolved",
};

const supplierDiscrepancyStatusTones: Record<
  SupplierDiscrepancyStatus,
  FormRow["statusTone"]
> = {
  open: "waiting",
  agreed: "active",
  resolved: "done",
};

const internalDiscrepancyStatusLabels: Record<InternalDiscrepancy["status"], string> = {
  pending_resolution: "Pending Resolution",
  replacement_approved: "Replacement Approved",
  cancelled: "Cancelled",
};

const internalDiscrepancyStatusTones: Record<
  InternalDiscrepancy["status"],
  FormRow["statusTone"]
> = {
  pending_resolution: "review",
  replacement_approved: "active",
  cancelled: "closed",
};

export function toSupplierReceiptFormRow(
  receipt: SupplierReceiptFormHeader,
  anchorRequisitionId: number | null,
): FormRow {
  return {
    key: `supplier_receipt:${receipt.supplierReceiptId}`,
    formType: "supplier_receipt",
    reference: formatSupplierReceiptNumber(receipt.supplierReceiptId),
    title: `${receipt.supplierName} receipt for ${formatPoNumber(receipt.purchaseOrderId)}`,
    module: "Delivery",
    sourceReference: formatPoNumber(receipt.purchaseOrderId),
    sourceHref: `/purchasing/orders/${receipt.purchaseOrderId}`,
    ownerName: receipt.receivedByName,
    participantUserIds: [receipt.receivedBy],
    occurredAt: receipt.receivedAt,
    statusLabel: receipt.signedAt === null ? "Recorded" : "Signed",
    statusTone: receipt.signedAt === null ? "active" : "done",
    quantitySummary: `${receipt.lineCount} line${receipt.lineCount === 1 ? "" : "s"}`,
    valueCents: null,
    href: `/delivery/receipts/${receipt.supplierReceiptId}`,
    printHref: `/delivery/receipts/${receipt.supplierReceiptId}`,
    waitingForRoles: receipt.signedAt === null ? ["inventory_custodian"] : [],
    anchorRequisitionId,
    anchorPurchaseOrderId: receipt.purchaseOrderId,
  };
}

export function toSupplierDiscrepancyFormRow(
  sdr: SupplierDiscrepancy,
  anchorRequisitionId: number | null,
): FormRow {
  return {
    key: `supplier_discrepancy:${sdr.supplierDiscrepancyId}`,
    formType: "supplier_discrepancy",
    reference: formatSdrNumber(sdr.supplierDiscrepancyId),
    title: `${sdr.supplierName} · ${sdr.itemCode} ${sdr.itemName}`,
    module: "Delivery",
    sourceReference: formatPoNumber(sdr.purchaseOrderId),
    sourceHref: `/purchasing/orders/${sdr.purchaseOrderId}`,
    ownerName: sdr.reportedByName,
    participantUserIds: [sdr.reportedBy],
    occurredAt: sdr.reportedAt,
    statusLabel: supplierDiscrepancyStatusLabels[sdr.status],
    statusTone: supplierDiscrepancyStatusTones[sdr.status],
    quantitySummary: `${formatQuantity(sdr.affectedQty)} ${sdr.unit}`,
    valueCents: null,
    href: "/delivery/sdr",
    printHref: `/delivery/sdr/${sdr.supplierDiscrepancyId}/print`,
    waitingForRoles: sdr.status === "open" ? ["inventory_custodian", "purchasing_staff"] : [],
    anchorRequisitionId,
    anchorPurchaseOrderId: sdr.purchaseOrderId,
  };
}

export function toInternalDiscrepancyFormRow(rdr: InternalDiscrepancy): FormRow {
  return {
    key: `internal_discrepancy:${rdr.internalDiscrepancyId}`,
    formType: "internal_discrepancy",
    reference: formatRdrNumber(rdr.internalDiscrepancyId),
    title: `${rdr.itemCode} ${rdr.itemName}`,
    module: "Delivery",
    sourceReference: rdr.rfNumber,
    sourceHref: `/requisitions/${rdr.requisitionId}`,
    ownerName: rdr.reportedByName,
    participantUserIds: [rdr.reportedBy],
    occurredAt: rdr.reportedAt,
    statusLabel: internalDiscrepancyStatusLabels[rdr.status],
    statusTone: internalDiscrepancyStatusTones[rdr.status],
    quantitySummary: `${formatQuantity(rdr.affectedQty)} ${rdr.unit}`,
    valueCents: null,
    href: "/delivery/rdr",
    printHref: `/delivery/rdr/${rdr.internalDiscrepancyId}/print`,
    waitingForRoles: rdr.status === "pending_resolution" ? ["requisition_approver"] : [],
    anchorRequisitionId: rdr.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

export function toReturnFormRow(header: ReturnFormHeader): FormRow {
  const awaitingInspection = header.pendingInspectionCount > 0;

  return {
    key: `return:${header.returnId}`,
    formType: "return",
    reference: formatReturnNumber(header.returnId),
    title: `Return for ${formatRfNumber(header.requisitionId, header.requisitionSubmittedAt)} · ${header.itemCodes}`,
    module: "Delivery",
    sourceReference: formatRfNumber(header.requisitionId, header.requisitionSubmittedAt),
    sourceHref: `/requisitions/${header.requisitionId}`,
    ownerName: header.receivedByName,
    participantUserIds: [header.receivedBy],
    occurredAt: header.returnedAt,
    statusLabel: awaitingInspection ? "Awaiting inspection" : "Inspected",
    statusTone: awaitingInspection ? "waiting" : "done",
    quantitySummary: `${formatQuantity(header.returnedQty)} ${header.units}`,
    valueCents: null,
    href: "/delivery/return-inspection",
    printHref: null,
    waitingForRoles: awaitingInspection ? ["inventory_custodian"] : [],
    anchorRequisitionId: header.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

/**
 * RF ids the actor may read, including the server-computed linked-purchase set
 * for Purchasing and Accounting.
 */
async function visibleRequisitionIds(
  actor: AppUser,
  requisitionIds: readonly number[],
): Promise<Set<number>> {
  const [anchored, linked] = await Promise.all([
    canViewRequisitionsService(actor, requisitionIds),
    canReadRequisitionsThroughPurchaseService(actor, requisitionIds),
  ]);

  for (const id of linked) {
    anchored.add(id);
  }

  return anchored;
}

/** Every delivery form row the actor may read. */
export async function listDeliveryFormRowsService(actor: AppUser): Promise<FormRow[]> {
  const [receipts, discrepancies, discrepancyRows, returns] = await Promise.all([
    findSupplierReceiptFormHeaders(db, FORM_ROW_LIMIT),
    findSupplierDiscrepancies(db, {}, FORM_ROW_LIMIT),
    findDiscrepancies(db, {}, FORM_ROW_LIMIT),
    findReturnFormHeaders(db, { limit: FORM_ROW_LIMIT }),
  ]);
  const rdrRows = await toDiscrepancies(discrepancyRows);

  const purchases = await listPurchaseOrderRequisitionLinksService([
    ...receipts.map((receipt) => receipt.purchaseOrderId),
    ...discrepancies.map((sdr) => sdr.purchaseOrderId),
  ]);

  const receiptRows = receipts.map((receipt) =>
    toSupplierReceiptFormRow(receipt, purchases.get(receipt.purchaseOrderId) ?? null),
  );
  const sdrRows = discrepancies.map((sdr) =>
    toSupplierDiscrepancyFormRow(sdr, purchases.get(sdr.purchaseOrderId) ?? null),
  );
  const rdrFormRows = rdrRows.map(toInternalDiscrepancyFormRow);
  const returnRows = returns.map(toReturnFormRow);

  const anchors = [
    ...new Set(
      [...receiptRows, ...sdrRows, ...rdrFormRows, ...returnRows]
        .map((row) => row.anchorRequisitionId)
        .filter((id): id is number => id !== null),
    ),
  ];
  const visible = await visibleRequisitionIds(actor, anchors);

  const receiptAndSdrVisible = RECEIPT_AND_SDR_ROLES.has(actor.role);
  const returnAndRdrVisible = RETURN_AND_RDR_ROLES.has(actor.role);

  const visibleReceiptRows = receiptAndSdrVisible
    ? receiptRows
    : receiptRows.filter(
        (row) => row.anchorRequisitionId !== null && visible.has(row.anchorRequisitionId),
      );
  const visibleSdrRows = receiptAndSdrVisible
    ? sdrRows
    : sdrRows.filter(
        (row) => row.anchorRequisitionId !== null && visible.has(row.anchorRequisitionId),
      );
  const visibleRdrRows = returnAndRdrVisible
    ? rdrFormRows
    : rdrFormRows.filter(
        (row) => row.anchorRequisitionId !== null && visible.has(row.anchorRequisitionId),
      );
  const visibleReturnRows = returnAndRdrVisible
    ? returnRows
    : returnRows.filter(
        (row) => row.anchorRequisitionId !== null && visible.has(row.anchorRequisitionId),
      );

  const acknowledgementAnchors = await listAcknowledgementReceiptAnchorsService();
  const linkedAcknowledgementRequisitions =
    await canReadRequisitionsThroughPurchaseService(
      actor,
      acknowledgementAnchors.map((anchor) => anchor.requisitionId),
    );
  const acknowledgementRows = await listAcknowledgementReceiptFormRowsService(
    actor,
    linkedAcknowledgementRequisitions,
  );

  return [
    ...visibleReceiptRows,
    ...visibleSdrRows,
    ...visibleRdrRows,
    ...visibleReturnRows,
    ...acknowledgementRows,
  ];
}

/** Delivery rows for one request's related-forms table. */
export async function listDeliveryChainRowsService(
  actor: AppUser,
  requisitionId: number,
): Promise<FormRow[]> {
  const [visible, linked] = await Promise.all([
    canViewRequisitionsService(actor, [requisitionId]),
    canReadRequisitionsThroughPurchaseService(actor, [requisitionId]),
  ]);

  if (!visible.has(requisitionId) && !linked.has(requisitionId)) {
    return [];
  }

  const rows = await listDeliveryFormRowsService(actor);
  return rows.filter((row) => row.anchorRequisitionId === requisitionId);
}

/** Supplier receipt and SDR rows for one purchase order's chain. */
export async function listDeliveryChainRowsForPurchaseOrderService(
  actor: AppUser,
  purchaseOrderId: number,
): Promise<FormRow[]> {
  const visible = await canViewPurchaseOrdersService(actor, [purchaseOrderId]);

  if (!visible.has(purchaseOrderId)) {
    return [];
  }

  const rows = await listDeliveryFormRowsService(actor);
  return rows.filter((row) => row.anchorPurchaseOrderId === purchaseOrderId);
}

/**
 * The printable SDR, or null when the actor may not read it. The free-text
 * problem is deliberately absent from this sheet (FORMS_ACCESS plan 6.0).
 */
export async function getSupplierDiscrepancyPrintService(
  actor: AppUser,
  supplierDiscrepancyId: number,
): Promise<SupplierDiscrepancyPrintDto | null> {
  const [sdr] = await findSupplierDiscrepancies(
    db,
    { supplierDiscrepancyId },
    1,
  );

  if (!sdr) {
    return null;
  }

  const allowed =
    RECEIPT_AND_SDR_ROLES.has(actor.role) ||
    (await canViewPurchaseOrdersService(actor, [sdr.purchaseOrderId])).has(
      sdr.purchaseOrderId,
    );

  if (!allowed) {
    return null;
  }

  return {
    supplierDiscrepancyId: sdr.supplierDiscrepancyId,
    sdrNumber: formatSdrNumber(sdr.supplierDiscrepancyId),
    purchaseOrderId: sdr.purchaseOrderId,
    poNumber: formatPoNumber(sdr.purchaseOrderId),
    supplierName: sdr.supplierName,
    itemCode: sdr.itemCode,
    itemName: sdr.itemName,
    unit: sdr.unit,
    affectedQty: sdr.affectedQty,
    outstandingQty: sdr.outstandingQty,
    status: sdr.status,
    reportedByName: sdr.reportedByName,
    reportedAt: sdr.reportedAt,
    resolutionAction: sdr.resolutionAction,
    commitment: sdr.commitment
      ? {
          agreedAction: sdr.commitment.agreedAction,
          committedQty: sdr.commitment.committedQty,
          expectedDeliveryDate: sdr.commitment.expectedDeliveryDate,
          status: sdr.commitment.status,
        }
      : null,
  };
}

/**
 * The printable RDR, or null when the actor may not read it. The free-text
 * problem is included only for viewers who can already open the request; a
 * linked PR/PO reader sees the summary only.
 */
export async function getRequesterDiscrepancyPrintService(
  actor: AppUser,
  internalDiscrepancyId: number,
): Promise<RequesterDiscrepancyPrintDto | null> {
  const [rdr] = await toDiscrepancies(
    await findDiscrepancies(db, { internalDiscrepancyId }, 1),
  );

  if (!rdr) {
    return null;
  }

  const [visible, linked] = await Promise.all([
    canViewRequisitionsService(actor, [rdr.requisitionId]),
    canReadRequisitionsThroughPurchaseService(actor, [rdr.requisitionId]),
  ]);

  if (
    !RETURN_AND_RDR_ROLES.has(actor.role) &&
    !visible.has(rdr.requisitionId) &&
    !linked.has(rdr.requisitionId)
  ) {
    return null;
  }

  return {
    internalDiscrepancyId: rdr.internalDiscrepancyId,
    rdrNumber: formatRdrNumber(rdr.internalDiscrepancyId),
    requisitionId: rdr.requisitionId,
    rfNumber: rdr.rfNumber,
    requesterName: rdr.requesterName,
    itemCode: rdr.itemCode,
    itemName: rdr.itemName,
    unit: rdr.unit,
    affectedQty: rdr.affectedQty,
    returnedQty: rdr.returnedQty,
    status: rdr.status,
    reportedByName: rdr.reportedByName,
    reportedAt: rdr.reportedAt,
    resolutionAction: rdr.resolutionAction,
    problem:
      RETURN_AND_RDR_ROLES.has(actor.role) || visible.has(rdr.requisitionId)
        ? rdr.problem
        : null,
  };
}
