import "server-only";

import { db } from "@/db";
import {
  roleCanAccessScreen,
  type AppRole,
  type AppUser,
  type FormRow,
} from "@/modules/core";
import {
  canReadRequisitionsThroughPurchaseService,
  canViewPurchaseOrdersService,
  formatPoNumber,
  lineTotalCents,
  listLinkedRequisitionIdsService,
  listPurchaseOrderIdsForRequisitionsService,
  listPurchaseOrderRequisitionLinksService,
  listPurchaseOrderSourcesService,
  listRequisitionSourcesService,
  sumCents,
  type PurchaseOrderSourceLink,
} from "@/modules/purchasing";
import {
  canViewRequisitionsService,
  formatRfNumber,
  listAcknowledgementReceiptFormRowsService,
  listReadableRequisitionIdsService,
  type RequisitionSourceLink,
} from "@/modules/requisition";

import {
  findReturnFormHeaders,
  findReturnPrintHeader,
  findReturnPrintLines,
  findSupplierReceiptFormHeaders,
  type ReturnFormHeader,
  type SupplierReceiptFormHeader,
} from "../repositories/delivery.form-row.repository";
import { findDiscrepancies } from "../repositories/delivery.repository";
import { findSupplierDiscrepancies } from "../repositories/supplier-discrepancy.repository";
import { findSupplierReceiptDetail } from "../repositories/supplier-receipt.repository";
import type { InternalDiscrepancy, SupplierReceiptDetail } from "../types/delivery.type";
import type {
  RequesterDiscrepancyPrintDto,
  ReturnPrintDto,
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

/**
 * Roles that read the full SDR: the SDR screen's viewers plus the
 * administrator. Every other reader gets the summary without the staff notes
 * (FORMS_ACCESS plan section 6.0).
 */
const SDR_FULL_REPORT_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "purchasing_staff",
  "accounting_associate",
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

/**
 * What a receipt or SDR row links to for one viewer: the PO (editor, print
 * sheet, or none) and the source RF number, so searching by RF finds the row.
 */
export type DeliveryOrderLinks = {
  anchorRequisitionId: number | null;
  order: PurchaseOrderSourceLink;
  rfReference: string | null;
};

function withRf(text: string, rfReference: string | null): string {
  return rfReference === null ? text : `${text} · ${rfReference}`;
}

/**
 * One supplier receipt row. The receipt page opens for its working roles and,
 * read-only, for anyone who may read its PO, which is everyone who sees the row.
 */
export function toSupplierReceiptFormRow(
  receipt: SupplierReceiptFormHeader,
  links: DeliveryOrderLinks,
): FormRow {
  return {
    key: `supplier_receipt:${receipt.supplierReceiptId}`,
    formType: "supplier_receipt",
    reference: formatSupplierReceiptNumber(receipt.supplierReceiptId),
    title: withRf(`${receipt.supplierName} receipt for ${links.order.reference}`, links.rfReference),
    module: "Delivery",
    sourceReference: links.order.reference,
    sourceHref: links.order.href,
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
    anchorRequisitionId: links.anchorRequisitionId,
    anchorPurchaseOrderId: receipt.purchaseOrderId,
  };
}

/** One SDR row. It opens the read-only SDR sheet, which every row reader may open. */
export function toSupplierDiscrepancyFormRow(
  sdr: SupplierDiscrepancy,
  links: DeliveryOrderLinks,
): FormRow {
  const printHref = `/delivery/sdr/${sdr.supplierDiscrepancyId}/print`;

  return {
    key: `supplier_discrepancy:${sdr.supplierDiscrepancyId}`,
    formType: "supplier_discrepancy",
    reference: formatSdrNumber(sdr.supplierDiscrepancyId),
    title: withRf(`${sdr.supplierName} · ${sdr.itemCode} ${sdr.itemName}`, links.rfReference),
    module: "Delivery",
    sourceReference: links.order.reference,
    sourceHref: links.order.href,
    ownerName: sdr.reportedByName,
    participantUserIds: [sdr.reportedBy],
    occurredAt: sdr.reportedAt,
    statusLabel: supplierDiscrepancyStatusLabels[sdr.status],
    statusTone: supplierDiscrepancyStatusTones[sdr.status],
    quantitySummary: `${formatQuantity(sdr.affectedQty)} ${sdr.unit}`,
    valueCents: null,
    href: printHref,
    printHref,
    waitingForRoles: sdr.status === "open" ? ["inventory_custodian", "purchasing_staff"] : [],
    anchorRequisitionId: links.anchorRequisitionId,
    anchorPurchaseOrderId: sdr.purchaseOrderId,
  };
}

/** One RDR row. It opens the read-only RDR sheet; the RF link follows the viewer. */
export function toInternalDiscrepancyFormRow(
  rdr: InternalDiscrepancy,
  source: RequisitionSourceLink | null,
): FormRow {
  const printHref = `/delivery/rdr/${rdr.internalDiscrepancyId}/print`;

  return {
    key: `internal_discrepancy:${rdr.internalDiscrepancyId}`,
    formType: "internal_discrepancy",
    reference: formatRdrNumber(rdr.internalDiscrepancyId),
    title: `${rdr.itemCode} ${rdr.itemName}`,
    module: "Delivery",
    sourceReference: rdr.rfNumber,
    sourceHref: source?.href ?? null,
    ownerName: rdr.reportedByName,
    participantUserIds: [rdr.reportedBy],
    occurredAt: rdr.reportedAt,
    statusLabel: internalDiscrepancyStatusLabels[rdr.status],
    statusTone: internalDiscrepancyStatusTones[rdr.status],
    quantitySummary: `${formatQuantity(rdr.affectedQty)} ${rdr.unit}`,
    valueCents: null,
    href: printHref,
    printHref,
    waitingForRoles: rdr.status === "pending_resolution" ? ["requisition_approver"] : [],
    anchorRequisitionId: rdr.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

/**
 * One return row. Returns have no sheet, so only the inspection queue's roles
 * get a link.
 */
export function toReturnFormRow(
  header: ReturnFormHeader,
  source: RequisitionSourceLink | null,
  canOpenQueue: boolean,
): FormRow {
  const awaitingInspection = header.pendingInspectionCount > 0;
  const rfNumber = formatRfNumber(header.requisitionId, header.requisitionSubmittedAt);
  const printHref = `/delivery/returns/${header.returnId}/print`;

  return {
    key: `return:${header.returnId}`,
    formType: "return",
    reference: formatReturnNumber(header.returnId),
    title: `Return for ${rfNumber} · ${header.itemCodes}`,
    module: "Delivery",
    sourceReference: rfNumber,
    sourceHref: source?.href ?? null,
    ownerName: header.receivedByName,
    participantUserIds: [header.receivedBy],
    occurredAt: header.returnedAt,
    statusLabel: awaitingInspection ? "Awaiting inspection" : "Inspected",
    statusTone: awaitingInspection ? "waiting" : "done",
    quantitySummary: `${formatQuantity(header.returnedQty)} ${header.units}`,
    valueCents: null,
    href: canOpenQueue ? "/delivery/return-inspection" : printHref,
    printHref,
    waitingForRoles: awaitingInspection ? ["inventory_custodian"] : [],
    anchorRequisitionId: header.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

/**
 * Query filters for the delivery rows: PO ids for receipts and SDRs, request
 * ids for RDRs and returns. Undefined reads every row of that kind; the cap
 * then applies to readable rows only.
 */
type DeliveryRowScope = {
  purchaseOrderIds?: readonly number[];
  requisitionIds?: readonly number[];
};

async function deliveryRowScope(
  actor: AppUser,
  linkedRequisitionIds: ReadonlySet<number>,
): Promise<DeliveryRowScope> {
  const everyReceipt = RECEIPT_AND_SDR_ROLES.has(actor.role);
  const everyReturn = RETURN_AND_RDR_ROLES.has(actor.role);

  if (everyReceipt && everyReturn) {
    return {};
  }

  const own = await listReadableRequisitionIdsService(actor);
  const requisitionIds = own === null ? null : [...new Set([...own, ...linkedRequisitionIds])];

  return {
    purchaseOrderIds: everyReceipt
      ? undefined
      : await listPurchaseOrderIdsForRequisitionsService(requisitionIds),
    requisitionIds: everyReturn || requisitionIds === null ? undefined : requisitionIds,
  };
}

/** Receipt, SDR, RDR, and return rows in the scope, with this viewer's links. */
async function listScopedDeliveryRows(
  actor: AppUser,
  scope: DeliveryRowScope,
): Promise<FormRow[]> {
  const [receipts, discrepancies, discrepancyRows, returns] = await Promise.all([
    findSupplierReceiptFormHeaders(db, {
      purchaseOrderIds: scope.purchaseOrderIds,
      limit: FORM_ROW_LIMIT,
    }),
    findSupplierDiscrepancies(db, { purchaseOrderIds: scope.purchaseOrderIds }, FORM_ROW_LIMIT),
    findDiscrepancies(
      db,
      { requisitionIds: scope.requisitionIds, newestFirst: true },
      FORM_ROW_LIMIT,
    ),
    findReturnFormHeaders(db, { requisitionIds: scope.requisitionIds, limit: FORM_ROW_LIMIT }),
  ]);
  const rdrs = await toDiscrepancies(discrepancyRows);

  const orderIds = [
    ...receipts.map((receipt) => receipt.purchaseOrderId),
    ...discrepancies.map((sdr) => sdr.purchaseOrderId),
  ];
  const [anchors, orderSources] = await Promise.all([
    listPurchaseOrderRequisitionLinksService(orderIds),
    listPurchaseOrderSourcesService(actor, orderIds),
  ]);
  const requestSources = await listRequisitionSourcesService(actor, [
    ...anchors.values(),
    ...rdrs.map((rdr) => rdr.requisitionId),
    ...returns.map((header) => header.requisitionId),
  ]);

  const orderLinks = (purchaseOrderId: number): DeliveryOrderLinks => {
    const anchor = anchors.get(purchaseOrderId) ?? null;

    return {
      anchorRequisitionId: anchor,
      order: orderSources.get(purchaseOrderId) ?? {
        reference: formatPoNumber(purchaseOrderId),
        href: null,
      },
      rfReference: anchor === null ? null : (requestSources.get(anchor)?.reference ?? null),
    };
  };
  const canOpenReturnQueue = roleCanAccessScreen(actor.role, "delivery-return-inspection");

  return [
    ...receipts.map((receipt) =>
      toSupplierReceiptFormRow(receipt, orderLinks(receipt.purchaseOrderId)),
    ),
    ...discrepancies.map((sdr) =>
      toSupplierDiscrepancyFormRow(sdr, orderLinks(sdr.purchaseOrderId)),
    ),
    ...rdrs.map((rdr) =>
      toInternalDiscrepancyFormRow(rdr, requestSources.get(rdr.requisitionId) ?? null),
    ),
    ...returns.map((header) =>
      toReturnFormRow(
        header,
        requestSources.get(header.requisitionId) ?? null,
        canOpenReturnQueue,
      ),
    ),
  ];
}

/** Every delivery form row the actor may read. */
export async function listDeliveryFormRowsService(actor: AppUser): Promise<FormRow[]> {
  const linkedRequisitionIds = await listLinkedRequisitionIdsService(actor);
  const scope = await deliveryRowScope(actor, linkedRequisitionIds);

  const [rows, acknowledgementRows] = await Promise.all([
    listScopedDeliveryRows(actor, scope),
    listAcknowledgementReceiptFormRowsService(actor, linkedRequisitionIds),
  ]);

  return [...rows, ...acknowledgementRows];
}

/** Receipt, SDR, AR, RDR, and return rows for one request's related-forms table. */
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

  const [rows, acknowledgementRows] = await Promise.all([
    listPurchaseOrderIdsForRequisitionsService([requisitionId]).then((purchaseOrderIds) =>
      listScopedDeliveryRows(actor, { purchaseOrderIds, requisitionIds: [requisitionId] }),
    ),
    listAcknowledgementReceiptFormRowsService(actor, linked, requisitionId),
  ]);

  return [...rows, ...acknowledgementRows];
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

  return listScopedDeliveryRows(actor, {
    purchaseOrderIds: [purchaseOrderId],
    requisitionIds: [],
  });
}

/**
 * A supplier receipt for a linked reader outside the receipt's working roles:
 * anyone who may read its PO (FORMS_ACCESS plan section 4.2) opens it
 * read-only, without the custodian's inspection notes. Null when the receipt
 * is missing or its PO is not readable.
 */
export async function getLinkedSupplierReceiptService(
  actor: AppUser,
  supplierReceiptId: number,
): Promise<SupplierReceiptDetail | null> {
  const detail = await db.transaction((tx) =>
    findSupplierReceiptDetail(tx, supplierReceiptId),
  );

  if (!detail) {
    return null;
  }

  const visible = await canViewPurchaseOrdersService(actor, [detail.purchaseOrderId]);

  if (!visible.has(detail.purchaseOrderId)) {
    return null;
  }

  return {
    ...detail,
    lines: detail.lines.map((line) => ({ ...line, inspectionNotes: null })),
    acceptedTotalCents: sumCents(
      detail.lines.map((line) => lineTotalCents(line.acceptedQty, line.unitPrice)),
    ),
  };
}

/**
 * The printable SDR, or null when the actor may not read it. The free-text
 * problem is deliberately absent from this sheet, and the resolution note is
 * shown only to the full-report roles (FORMS_ACCESS plan 6.0).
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
    resolutionAction: SDR_FULL_REPORT_ROLES.has(actor.role) ? sdr.resolutionAction : null,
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
 * The printable Item Return, or null when the actor may not read it. Working
 * roles and viewers who can open the request see the whole report; a linked
 * PR/PO reader gets the summary without the RDR problem or resolution.
 */
export async function getReturnPrintService(
  actor: AppUser,
  returnId: number,
): Promise<ReturnPrintDto | null> {
  const header = await findReturnPrintHeader(db, returnId);

  if (!header) {
    return null;
  }

  const [visible, linked] = await Promise.all([
    canViewRequisitionsService(actor, [header.requisitionId]),
    canReadRequisitionsThroughPurchaseService(actor, [header.requisitionId]),
  ]);
  const fullReport =
    RETURN_AND_RDR_ROLES.has(actor.role) || visible.has(header.requisitionId);

  if (!fullReport && !linked.has(header.requisitionId)) {
    return null;
  }

  const lines = await findReturnPrintLines(db, returnId);

  return {
    returnId: header.returnId,
    returnNumber: formatReturnNumber(header.returnId),
    returnedAt: header.returnedAt,
    status:
      header.status === "held" || header.status === "inspected"
        ? header.status
        : "pending_inspection",
    receivedByName: header.receivedByName,
    internalDiscrepancyId: header.internalDiscrepancyId,
    rdrNumber: formatRdrNumber(header.internalDiscrepancyId),
    rdrStatus: header.rdrStatus,
    requisitionId: header.requisitionId,
    rfNumber: formatRfNumber(header.requisitionId, header.requisitionSubmittedAt),
    requesterName: header.requesterName,
    problem: fullReport ? header.problem : null,
    resolutionAction: fullReport ? header.resolutionAction : null,
    lines,
  };
}

/**
 * The printable RDR, or null when the actor may not read it. The free-text
 * problem and resolution are included only for viewers who can already open
 * the request; a linked PR/PO reader sees the summary only.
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

  // Staff notes (the problem and the resolution) stay with readers who may
  // open the request; a linked PR/PO reader sees the summary only.
  const fullReport = RETURN_AND_RDR_ROLES.has(actor.role) || visible.has(rdr.requisitionId);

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
    resolutionAction: fullReport ? rdr.resolutionAction : null,
    problem: fullReport ? rdr.problem : null,
  };
}
