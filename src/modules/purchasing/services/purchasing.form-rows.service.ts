import "server-only";

import { db } from "@/db";
import type { AppRole, AppUser, FormRow } from "@/modules/core";
import {
  canViewRequisitionsService,
  getRequisitionDetailService,
} from "@/modules/requisition";

import {
  findAllRequisitionIdsWithPurchaseLinks,
  findPurchaseOrderForForm,
  findPurchaseOrderIdsForRequisition,
  findPurchaseOrderSourceRequisitionIds,
  findPurchaseOrdersForForms,
  findPurchaseRequisitionIdsForRequisition,
  findPurchaseRequisitionsForForms,
  findRequisitionIdsWithPurchaseLinks,
  findSourcePurchaseRequisitionIdsForOrder,
} from "../repositories/purchasing.form-row.repository";
import {
  findPurchaseRequisitionById,
  findPurchaseRequisitions,
} from "../repositories/purchase-requisition.repository";
import type {
  PurchaseOrderPrintDto,
  PurchaseRequisitionPrintDto,
} from "../types/purchasing.print.type";
import type {
  PurchaseOrderDto,
  PurchaseOrderStatus,
  PurchaseRequisitionDto,
  PurchaseRequisitionReason,
  PurchaseRequisitionStatus,
} from "../types/purchasing.dto";
import { lineTotalCents, moneyToCents, sumCents } from "../utils/money.util";
import { formatPoNumber } from "../utils/po-number.util";
import { formatPrNumber } from "../utils/pr-number.util";

// Read-only form rows for purchase requests and purchase orders. Purchasing
// and Accounting see the procurement rows they work; every other role reads a
// PR/PO only through a requisition it may already open (FORMS_ACCESS plan
// section 4.2).

const FORM_ROW_LIMIT = 100;

/** Roles that already work procurement and may read every PR/PO. */
const PROCUREMENT_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "inventory_manager",
  "purchasing_staff",
  "accounting_associate",
  "system_administrator",
]);

const purchaseRequisitionStatusLabels: Record<PurchaseRequisitionStatus, string> = {
  open: "Open",
  covered: "Covered",
  cancelled: "Cancelled",
};

const purchaseRequisitionStatusTones: Record<PurchaseRequisitionStatus, FormRow["statusTone"]> = {
  open: "waiting",
  covered: "done",
  cancelled: "closed",
};

const purchaseRequisitionReasonLabels: Record<PurchaseRequisitionReason, string> = {
  shortage: "Shortage",
  reorder: "Reorder",
};

const purchaseOrderStatusLabels: Record<PurchaseOrderStatus, string> = {
  pending_approval: "Pending Approval",
  for_revision: "For Revision",
  approved: "Approved",
  placed: "Placed",
  partially_received: "Partially Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

const purchaseOrderStatusTones: Record<PurchaseOrderStatus, FormRow["statusTone"]> = {
  pending_approval: "waiting",
  for_revision: "review",
  approved: "active",
  placed: "active",
  partially_received: "active",
  closed: "done",
  cancelled: "closed",
};

const purchaseOrderWaitingRoles: Record<PurchaseOrderStatus, readonly AppRole[]> = {
  pending_approval: ["accounting_associate"],
  for_revision: ["purchasing_staff"],
  approved: [],
  placed: ["inventory_custodian", "delivery_operations"],
  partially_received: ["inventory_custodian", "delivery_operations"],
  closed: [],
  cancelled: [],
};

function sourceRequisition(requisitionId: number | null): {
  sourceReference: string | null;
  sourceHref: string | null;
} {
  return requisitionId === null
    ? { sourceReference: null, sourceHref: null }
    : {
        sourceReference: `RF #${requisitionId}`,
        sourceHref: `/requisitions/${requisitionId}`,
      };
}

/** The first non-null requisition line anchor on a PR. */
function requisitionAnchor(pr: PurchaseRequisitionDto): number | null {
  return pr.lines.find((line) => line.requisitionId !== null)?.requisitionId ?? null;
}

export function toPurchaseRequisitionFormRow(pr: PurchaseRequisitionDto): FormRow {
  const anchorRequisitionId = requisitionAnchor(pr);
  const options = sourceRequisition(anchorRequisitionId);

  return {
    key: `purchase_requisition:${pr.purchaseRequisitionId}`,
    formType: "purchase_requisition",
    reference: formatPrNumber(pr.purchaseRequisitionId),
    title: `${purchaseRequisitionReasonLabels[pr.requestReason]} purchase request`,
    module: "Purchasing",
    sourceReference: options.sourceReference,
    sourceHref: options.sourceHref,
    ownerName: pr.requestedByName,
    participantUserIds: [pr.requestedBy],
    occurredAt: pr.requestedAt,
    statusLabel: purchaseRequisitionStatusLabels[pr.status],
    statusTone: purchaseRequisitionStatusTones[pr.status],
    quantitySummary: `${pr.lines.length} line${pr.lines.length === 1 ? "" : "s"}`,
    valueCents: null,
    href: `/purchasing/requisitions/${pr.purchaseRequisitionId}`,
    printHref: `/purchasing/requisitions/${pr.purchaseRequisitionId}/print`,
    waitingForRoles: pr.status === "open" ? ["purchasing_staff"] : [],
    anchorRequisitionId,
    anchorPurchaseOrderId: null,
  };
}

export function toPurchaseOrderFormRow(
  order: PurchaseOrderDto & { preparedAt: Date },
  anchorRequisitionId: number | null,
): FormRow {
  const options = sourceRequisition(anchorRequisitionId);
  const valueCents = sumCents(
    order.lines.map((line) => lineTotalCents(line.orderedQty, line.unitPrice)),
  );

  return {
    key: `purchase_order:${order.purchaseOrderId}`,
    formType: "purchase_order",
    reference: formatPoNumber(order.purchaseOrderId),
    title: `${order.supplierName} · ${order.lines.length} line${order.lines.length === 1 ? "" : "s"}`,
    module: "Purchasing",
    sourceReference: options.sourceReference,
    sourceHref: options.sourceHref,
    ownerName: order.preparedByName,
    participantUserIds: [
      ...new Set(
        [order.preparedBy, order.approvedBy].filter(
          (id): id is number => id !== null,
        ),
      ),
    ],
    occurredAt: order.preparedAt,
    statusLabel: purchaseOrderStatusLabels[order.status],
    statusTone: purchaseOrderStatusTones[order.status],
    quantitySummary: `${order.lines.length} line${order.lines.length === 1 ? "" : "s"}`,
    valueCents,
    href: `/purchasing/orders/${order.purchaseOrderId}`,
    printHref: `/purchasing/orders/${order.purchaseOrderId}/print`,
    waitingForRoles: purchaseOrderWaitingRoles[order.status],
    anchorRequisitionId,
    anchorPurchaseOrderId: order.purchaseOrderId,
  };
}

/** PR and PO rows the actor may read. */
export async function listPurchasingFormRowsService(actor: AppUser): Promise<FormRow[]> {
  const [requests, orders] = await Promise.all([
    findPurchaseRequisitionsForForms(db, FORM_ROW_LIMIT),
    findPurchaseOrdersForForms(db, FORM_ROW_LIMIT),
  ]);

  const orderLinks = await findPurchaseOrderSourceRequisitionIds(
    db,
    orders.map((order) => order.purchaseOrderId),
  );
  const sourceByOrder = new Map(
    orderLinks.map((link) => [link.purchaseOrderId, link.requisitionId]),
  );

  const rows = [
    ...requests.map(toPurchaseRequisitionFormRow),
    ...orders.map((order) =>
      toPurchaseOrderFormRow(order, sourceByOrder.get(order.purchaseOrderId) ?? null),
    ),
  ];

  if (PROCUREMENT_ROLES.has(actor.role)) {
    return rows;
  }

  const anchors = [
    ...new Set(
      rows
        .map((row) => row.anchorRequisitionId)
        .filter((id): id is number => id !== null),
    ),
  ];
  const visible = await canViewRequisitionsService(actor, anchors);

  return rows.filter(
    (row) => row.anchorRequisitionId !== null && visible.has(row.anchorRequisitionId),
  );
}

/**
 * The first source requisition per PO, for rows that anchor on a purchase
 * order. Delivery uses it to show the RF behind a receipt or SDR.
 */
export async function listPurchaseOrderRequisitionLinksService(
  purchaseOrderIds: readonly number[],
): Promise<Map<number, number>> {
  const links = await findPurchaseOrderSourceRequisitionIds(db, purchaseOrderIds);
  const byOrder = new Map<number, number>();

  for (const link of links) {
    if (!byOrder.has(link.purchaseOrderId)) {
      byOrder.set(link.purchaseOrderId, link.requisitionId);
    }
  }

  return byOrder;
}

/**
 * Batch PO record access. Procurement roles read their rows; every other role
 * reads a PO only while the source requisition is readable.
 */
export async function canViewPurchaseOrdersService(
  actor: AppUser,
  purchaseOrderIds: readonly number[],
): Promise<Set<number>> {
  const ids = [...new Set(purchaseOrderIds)];

  if (ids.length === 0) {
    return new Set();
  }

  if (PROCUREMENT_ROLES.has(actor.role)) {
    return new Set(ids);
  }

  const links = await findPurchaseOrderSourceRequisitionIds(db, ids);
  const visible = await canViewRequisitionsService(
    actor,
    links.map((link) => link.requisitionId),
  );

  return new Set(
    links
      .filter((link) => visible.has(link.requisitionId))
      .map((link) => link.purchaseOrderId),
  );
}

/**
 * Purchasing and Accounting may read a request only through a PR or PO that
 * already links to it. This is the server-computed flag the RF print sheet
 * accepts; it never grants a write.
 */
export async function canReadRequisitionThroughPurchaseService(
  actor: AppUser,
  requisitionId: number,
): Promise<boolean> {
  if (actor.role !== "purchasing_staff" && actor.role !== "accounting_associate") {
    return false;
  }

  const requests = await findPurchaseRequisitionIdsForRequisition(db, requisitionId);
  return requests.length > 0;
}

/** Batch form of {@link canReadRequisitionThroughPurchaseService}. */
export async function canReadRequisitionsThroughPurchaseService(
  actor: AppUser,
  requisitionIds: readonly number[],
): Promise<Set<number>> {
  if (actor.role !== "purchasing_staff" && actor.role !== "accounting_associate") {
    return new Set();
  }

  return findRequisitionIdsWithPurchaseLinks(db, requisitionIds);
}

/** PR and PO rows for one request's related-forms table. */
export async function listPurchaseChainRowsService(
  actor: AppUser,
  requisitionId: number,
): Promise<FormRow[]> {
  const detail = await getRequisitionDetailService(actor, requisitionId);
  const visible =
    detail !== null ||
    (await canReadRequisitionThroughPurchaseService(actor, requisitionId));

  if (!visible) {
    return [];
  }

  const [requestIds, orderIds] = await Promise.all([
    findPurchaseRequisitionIdsForRequisition(db, requisitionId),
    findPurchaseOrderIdsForRequisition(db, requisitionId),
  ]);

  const [requests, orders] = await Promise.all([
    Promise.all(
      requestIds.map((id) => findPurchaseRequisitions(db, { purchaseRequisitionId: id, limit: 1 })),
    ),
    Promise.all(orderIds.map((id) => findPurchaseOrderForForm(db, id))),
  ]);

  return [
    ...requests.flat().map(toPurchaseRequisitionFormRow),
    ...orders
      .filter((order): order is NonNullable<typeof order> => order !== null)
      .map((order) => toPurchaseOrderFormRow(order, requisitionId)),
  ];
}

/** The source PR rows and the PO row for one purchase order's chain. */
export async function listPurchaseOrderChainRowsService(
  actor: AppUser,
  purchaseOrderId: number,
): Promise<FormRow[]> {
  const visible = await canViewPurchaseOrdersService(actor, [purchaseOrderId]);

  if (!visible.has(purchaseOrderId)) {
    return [];
  }

  const [order, requestIds, links] = await Promise.all([
    findPurchaseOrderForForm(db, purchaseOrderId),
    findSourcePurchaseRequisitionIdsForOrder(db, purchaseOrderId),
    findPurchaseOrderSourceRequisitionIds(db, [purchaseOrderId]),
  ]);

  if (!order) {
    return [];
  }

  const requests = await Promise.all(
    requestIds.map((id) => findPurchaseRequisitions(db, { purchaseRequisitionId: id, limit: 1 })),
  );
  const sourceRequisitionId = links[0]?.requisitionId ?? null;

  return [
    ...requests.flat().map(toPurchaseRequisitionFormRow),
    toPurchaseOrderFormRow(order, sourceRequisitionId),
  ];
}

/** The printable Purchase Request, or null when the actor may not read it. */
export async function getPurchaseRequisitionPrintService(
  actor: AppUser,
  purchaseRequisitionId: number,
): Promise<PurchaseRequisitionPrintDto | null> {
  const request = await findPurchaseRequisitionById(db, purchaseRequisitionId);

  if (!request) {
    return null;
  }

  const anchor = requisitionAnchor(request);
  const visible =
    PROCUREMENT_ROLES.has(actor.role) ||
    (anchor !== null &&
      (await canViewRequisitionsService(actor, [anchor])).has(anchor));

  if (!visible) {
    return null;
  }

  return {
    purchaseRequisitionId: request.purchaseRequisitionId,
    prNumber: formatPrNumber(request.purchaseRequisitionId),
    requestedByName: request.requestedByName,
    requestedAt: request.requestedAt,
    requestReason: request.requestReason,
    status: request.status,
    sourceRequisitionId: anchor,
    lines: request.lines.map((line) => ({
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      requestedQty: line.requestedQty,
      committedQty: line.committedQty,
      remainingQty: line.remainingQty,
    })),
  };
}

/** The printable Purchase Order, or null when the actor may not read it. */
export async function getPurchaseOrderPrintService(
  actor: AppUser,
  purchaseOrderId: number,
): Promise<PurchaseOrderPrintDto | null> {
  const visible = await canViewPurchaseOrdersService(actor, [purchaseOrderId]);

  if (!visible.has(purchaseOrderId)) {
    return null;
  }

  const order = await findPurchaseOrderForForm(db, purchaseOrderId);

  if (!order) {
    return null;
  }

  const links = await findPurchaseOrderSourceRequisitionIds(db, [purchaseOrderId]);
  const linesTotalCents = sumCents(
    order.lines.map((line) => lineTotalCents(line.orderedQty, line.unitPrice)),
  );

  return {
    purchaseOrderId: order.purchaseOrderId,
    poNumber: formatPoNumber(order.purchaseOrderId),
    supplierName: order.supplierName,
    status: order.status,
    currentVersion: order.currentVersion,
    preparedByName: order.preparedByName,
    approvedByName: order.approvedByName,
    orderedAt: order.orderedAt,
    approvedAt: order.approvedAt,
    deliveryTerms: order.deliveryTerms,
    deliveryFee: order.deliveryFee,
    sourceRequisitionId: links[0]?.requisitionId ?? null,
    lines: order.lines.map((line) => ({
      purchaseOrderLineId: line.purchaseOrderLineId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      orderedQty: line.orderedQty,
      unitPrice: line.unitPrice,
      lineTotalCents: lineTotalCents(line.orderedQty, line.unitPrice),
    })),
    totalCents: linesTotalCents + moneyToCents(order.deliveryFee),
  };
}

/**
 * The requisitions a procurement reader may open read-only through a linked
 * PR/PO. Other roles use their normal requisition access.
 */
export async function listLinkedRequisitionIdsService(
  actor: AppUser,
): Promise<Set<number>> {
  if (actor.role !== "purchasing_staff" && actor.role !== "accounting_associate") {
    return new Set();
  }

  return new Set(await findAllRequisitionIdsWithPurchaseLinks(db));
}
