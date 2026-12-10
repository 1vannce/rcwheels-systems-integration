import "server-only";

import { db } from "@/db";
import {
  roleCanAccessScreen,
  type AppRole,
  type AppUser,
  type FormRow,
} from "@/modules/core";
import {
  getRequisitionDetailService,
  getRequisitionPrintService,
  listReadableRequisitionIdsService,
  listRequisitionSourceLinksService,
  type RequisitionSourceLink,
} from "@/modules/requisition";

import {
  findAllRequisitionIdsWithPurchaseLinks,
  findPurchaseIdsForOrderStatuses,
  findPurchaseOrderForForm,
  findPurchaseTotalsByRequisition,
  findPurchaseOrderIdsForRequisition,
  findPurchaseOrderIdsForRequisitions,
  findPurchaseOrderSourceRequisitionIds,
  findPurchaseOrdersForForms,
  findPurchaseRequisitionIdsForRequisition,
  findPurchaseRequisitionIdsForRequisitions,
  findPurchaseRequisitionsForForms,
  findRequisitionIdsWithPurchaseLinks,
  findSourcePurchaseRequisitionIdsForOrder,
} from "../repositories/purchasing.form-row.repository";
import { findPurchaseRequisitionById } from "../repositories/purchase-requisition.repository";
import { findQuoteForPo } from "../repositories/supplier-quote.repository";
import { findSupplierById } from "../repositories/supplier.repository";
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
// PR/PO only through a requisition it may already open, and Delivery
// Operations also through the POs it receives goods for (FORMS_ACCESS plan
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

/**
 * POs already sent to the supplier. Delivery Operations receives goods against
 * them, so it reads them and their source PRs ("V via PO" in section 4.2).
 */
const DELIVERY_READABLE_ORDER_STATUSES: readonly PurchaseOrderStatus[] = [
  "placed",
  "partially_received",
  "closed",
];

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

/** A PO reference with the link this viewer may follow, if any. */
export type PurchaseOrderSourceLink = { reference: string; href: string | null };

/**
 * The links one viewer may follow from a PR or PO row: the source RF (its
 * page, its print sheet, or none) and whether the record's own page opens.
 * Without the page, the row opens the read-only print sheet.
 */
export type PurchaseRowLinks = {
  source: RequisitionSourceLink | null;
  canOpenPage: boolean;
};

/** The first non-null requisition line anchor on a PR. */
function requisitionAnchor(pr: PurchaseRequisitionDto): number | null {
  return pr.lines.find((line) => line.requisitionId !== null)?.requisitionId ?? null;
}

function lineCount(count: number): string {
  return `${count} line${count === 1 ? "" : "s"}`;
}

export function toPurchaseRequisitionFormRow(
  pr: PurchaseRequisitionDto,
  links: PurchaseRowLinks,
): FormRow {
  const printHref = `/purchasing/requisitions/${pr.purchaseRequisitionId}/print`;

  return {
    key: `purchase_requisition:${pr.purchaseRequisitionId}`,
    formType: "purchase_requisition",
    reference: formatPrNumber(pr.purchaseRequisitionId),
    title: `${purchaseRequisitionReasonLabels[pr.requestReason]} purchase request`,
    module: "Purchasing",
    sourceReference: links.source?.reference ?? null,
    sourceHref: links.source?.href ?? null,
    ownerName: pr.requestedByName,
    participantUserIds: [pr.requestedBy],
    occurredAt: pr.requestedAt,
    statusLabel: purchaseRequisitionStatusLabels[pr.status],
    statusTone: purchaseRequisitionStatusTones[pr.status],
    quantitySummary: lineCount(pr.lines.length),
    valueCents: null,
    href: links.canOpenPage
      ? `/purchasing/requisitions/${pr.purchaseRequisitionId}`
      : printHref,
    printHref,
    waitingForRoles: pr.status === "open" ? ["purchasing_staff"] : [],
    anchorRequisitionId: requisitionAnchor(pr),
    anchorPurchaseOrderId: null,
  };
}

/** One PO row. Its value matches the printed total, delivery fee included. */
export function toPurchaseOrderFormRow(
  order: PurchaseOrderDto & { preparedAt: Date },
  anchorRequisitionId: number | null,
  links: PurchaseRowLinks,
): FormRow {
  const printHref = `/purchasing/orders/${order.purchaseOrderId}/print`;
  const valueCents =
    sumCents(order.lines.map((line) => lineTotalCents(line.orderedQty, line.unitPrice))) +
    moneyToCents(order.deliveryFee) -
    moneyToCents(order.discount);

  return {
    key: `purchase_order:${order.purchaseOrderId}`,
    formType: "purchase_order",
    reference: formatPoNumber(order.purchaseOrderId),
    title: `${order.supplierName} · ${lineCount(order.lines.length)}`,
    module: "Purchasing",
    sourceReference: links.source?.reference ?? null,
    sourceHref: links.source?.href ?? null,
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
    quantitySummary: lineCount(order.lines.length),
    valueCents,
    href: links.canOpenPage ? `/purchasing/orders/${order.purchaseOrderId}` : printHref,
    printHref,
    waitingForRoles: purchaseOrderWaitingRoles[order.status],
    anchorRequisitionId,
    anchorPurchaseOrderId: order.purchaseOrderId,
  };
}

/**
 * The PR and PO ids a reader outside procurement may read, or null when the
 * actor reads every one. Row lists, chains, print sheets, and batch checks all
 * use it, so a row is shown exactly when its sheet opens.
 */
async function readablePurchaseIds(
  actor: AppUser,
): Promise<{ requests: Set<number>; orders: Set<number> } | null> {
  if (PROCUREMENT_ROLES.has(actor.role)) {
    return null;
  }

  const readableRequisitions = await listReadableRequisitionIdsService(actor);
  const requisitionIds = readableRequisitions === null ? null : [...readableRequisitions];

  const [requestIds, orderIds, received] = await Promise.all([
    findPurchaseRequisitionIdsForRequisitions(db, requisitionIds),
    findPurchaseOrderIdsForRequisitions(db, requisitionIds),
    actor.role === "delivery_operations"
      ? findPurchaseIdsForOrderStatuses(db, DELIVERY_READABLE_ORDER_STATUSES)
      : { purchaseOrderIds: [], purchaseRequisitionIds: [] },
  ]);

  return {
    requests: new Set([...requestIds, ...received.purchaseRequisitionIds]),
    orders: new Set([...orderIds, ...received.purchaseOrderIds]),
  };
}

/** The first source requisition per PO. */
async function firstSourceRequisitions(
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

/** PR and PO rows with the links this viewer may follow. */
async function toPurchaseRows(
  actor: AppUser,
  requests: readonly PurchaseRequisitionDto[],
  orders: readonly (PurchaseOrderDto & { preparedAt: Date })[],
  orderAnchors: ReadonlyMap<number, number>,
): Promise<FormRow[]> {
  const anchors = [
    ...requests.map(requisitionAnchor),
    ...orders.map((order) => orderAnchors.get(order.purchaseOrderId) ?? null),
  ].filter((id): id is number => id !== null);
  const sources = await listRequisitionSourcesService(actor, anchors);
  const sourceFor = (anchor: number | null) =>
    anchor === null ? null : (sources.get(anchor) ?? null);

  const canOpenRequest = roleCanAccessScreen(actor.role, "purchasing-pr-detail");
  const canOpenOrder = roleCanAccessScreen(actor.role, "purchasing-po-editor");

  return [
    ...requests.map((pr) =>
      toPurchaseRequisitionFormRow(pr, {
        source: sourceFor(requisitionAnchor(pr)),
        canOpenPage: canOpenRequest,
      }),
    ),
    ...orders.map((order) => {
      const anchor = orderAnchors.get(order.purchaseOrderId) ?? null;

      return toPurchaseOrderFormRow(order, anchor, {
        source: sourceFor(anchor),
        canOpenPage: canOpenOrder,
      });
    }),
  ];
}

/** PR and PO rows the actor may read, newest first, scoped before the cap. */
export async function listPurchasingFormRowsService(actor: AppUser): Promise<FormRow[]> {
  const readable = await readablePurchaseIds(actor);
  const [requests, orders] = await Promise.all([
    findPurchaseRequisitionsForForms(db, {
      purchaseRequisitionIds: readable ? [...readable.requests] : undefined,
      limit: FORM_ROW_LIMIT,
    }),
    findPurchaseOrdersForForms(db, {
      purchaseOrderIds: readable ? [...readable.orders] : undefined,
      limit: FORM_ROW_LIMIT,
    }),
  ]);
  const orderAnchors = await firstSourceRequisitions(
    orders.map((order) => order.purchaseOrderId),
  );

  return toPurchaseRows(actor, requests, orders, orderAnchors);
}

/**
 * The first source requisition per PO, for rows that anchor on a purchase
 * order. Delivery uses it to show the RF behind a receipt or SDR.
 */
export async function listPurchaseOrderRequisitionLinksService(
  purchaseOrderIds: readonly number[],
): Promise<Map<number, number>> {
  return firstSourceRequisitions(purchaseOrderIds);
}

/** PO ids answering any of these requests; null means any request. */
export async function listPurchaseOrderIdsForRequisitionsService(
  requisitionIds: readonly number[] | null,
): Promise<number[]> {
  return findPurchaseOrderIdsForRequisitions(db, requisitionIds);
}

/**
 * Batch PO record access. Procurement roles read their rows; every other role
 * reads a PO only while a source requisition is readable, and Delivery
 * Operations also reads the POs it receives goods for.
 */
export async function canViewPurchaseOrdersService(
  actor: AppUser,
  purchaseOrderIds: readonly number[],
): Promise<Set<number>> {
  const ids = [...new Set(purchaseOrderIds)];

  if (ids.length === 0) {
    return new Set();
  }

  const readable = await readablePurchaseIds(actor);

  return readable === null
    ? new Set(ids)
    : new Set(ids.filter((id) => readable.orders.has(id)));
}

/**
 * The PO number and the link this viewer may follow for each PO: the editor
 * for Purchasing, the print sheet for other readers, or none.
 */
export async function listPurchaseOrderSourcesService(
  actor: AppUser,
  purchaseOrderIds: readonly number[],
): Promise<Map<number, PurchaseOrderSourceLink>> {
  const ids = [...new Set(purchaseOrderIds)];
  const canOpenEditor = roleCanAccessScreen(actor.role, "purchasing-po-editor");
  const visible = canOpenEditor
    ? new Set(ids)
    : await canViewPurchaseOrdersService(actor, ids);

  return new Map(
    ids.map((id) => [
      id,
      {
        reference: formatPoNumber(id),
        href: canOpenEditor
          ? `/purchasing/orders/${id}`
          : visible.has(id)
            ? `/purchasing/orders/${id}/print`
            : null,
      },
    ]),
  );
}

/**
 * The RF number and the link this viewer may follow for each request,
 * counting the read-only print sheet Purchasing and Accounting reach through
 * a linked PR/PO.
 */
export async function listRequisitionSourcesService(
  actor: AppUser,
  requisitionIds: readonly number[],
): Promise<Map<number, RequisitionSourceLink>> {
  const linked = await canReadRequisitionsThroughPurchaseService(actor, requisitionIds);

  return listRequisitionSourceLinksService(actor, requisitionIds, linked);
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

/**
 * PR and PO rows for one request's related-forms table.
 *
 * Pass `requestVisible` when the caller already loaded the request (the
 * request detail page has), so this does not read the header, lines, history,
 * and receipts a second time. `false` still allows the linked PR/PO reader
 * path; omit it to keep the original access check.
 */
export async function listPurchaseChainRowsService(
  actor: AppUser,
  requisitionId: number,
  requestVisible?: boolean,
): Promise<FormRow[]> {
  const visible =
    requestVisible === true ||
    (requestVisible !== false &&
      (await getRequisitionDetailService(actor, requisitionId)) !== null) ||
    (await canReadRequisitionThroughPurchaseService(actor, requisitionId));

  if (!visible) {
    return [];
  }

  const [requestIds, orderIds] = await Promise.all([
    findPurchaseRequisitionIdsForRequisition(db, requisitionId),
    findPurchaseOrderIdsForRequisition(db, requisitionId),
  ]);

  const [requests, orders] = await Promise.all([
    findPurchaseRequisitionsForForms(db, {
      purchaseRequisitionIds: requestIds,
      limit: FORM_ROW_LIMIT,
    }),
    findPurchaseOrdersForForms(db, { purchaseOrderIds: orderIds, limit: FORM_ROW_LIMIT }),
  ]);

  return toPurchaseRows(
    actor,
    requests,
    orders,
    new Map(orders.map((order) => [order.purchaseOrderId, requisitionId])),
  );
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

  const [orders, requestIds, orderAnchors] = await Promise.all([
    findPurchaseOrdersForForms(db, { purchaseOrderIds: [purchaseOrderId], limit: 1 }),
    findSourcePurchaseRequisitionIdsForOrder(db, purchaseOrderId),
    firstSourceRequisitions([purchaseOrderId]),
  ]);

  if (orders.length === 0) {
    return [];
  }

  const requests = await findPurchaseRequisitionsForForms(db, {
    purchaseRequisitionIds: requestIds,
    limit: FORM_ROW_LIMIT,
  });

  return toPurchaseRows(actor, requests, orders, orderAnchors);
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

  const readable = await readablePurchaseIds(actor);

  if (readable !== null && !readable.requests.has(purchaseRequisitionId)) {
    return null;
  }

  const anchor = requisitionAnchor(request);
  const source =
    anchor === null ? null : (await listRequisitionSourcesService(actor, [anchor])).get(anchor);

  return {
    purchaseRequisitionId: request.purchaseRequisitionId,
    prNumber: formatPrNumber(request.purchaseRequisitionId),
    requestedByName: request.requestedByName,
    requestedAt: request.requestedAt,
    requestReason: request.requestReason,
    status: request.status,
    sourceRequisitionId: anchor,
    sourceRfNumber: source?.reference ?? null,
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

  const sourceRequisitionId =
    (await firstSourceRequisitions([purchaseOrderId])).get(purchaseOrderId) ?? null;
  const linkedPurchaseAccess =
    sourceRequisitionId === null
      ? false
      : await canReadRequisitionThroughPurchaseService(actor, sourceRequisitionId);
  const currentRevision =
    order.revisions.find(
      (revision) => revision.versionNo === order.currentVersion,
    ) ?? null;
  const [supplier, source, sourceRequest, sourceQuote] = await Promise.all([
    findSupplierById(db, order.supplierId),
    sourceRequisitionId === null
      ? Promise.resolve(undefined)
      : listRequisitionSourcesService(actor, [sourceRequisitionId]).then(
          (links) => links.get(sourceRequisitionId),
        ),
    sourceRequisitionId === null
      ? Promise.resolve(null)
      : getRequisitionPrintService(actor, sourceRequisitionId, linkedPurchaseAccess),
    currentRevision?.sourceQuoteId == null
      ? Promise.resolve(null)
      : findQuoteForPo(db, currentRevision.sourceQuoteId),
  ]);
  const linesTotalCents = sumCents(
    order.lines.map((line) => lineTotalCents(line.orderedQty, line.unitPrice)),
  );

  return {
    purchaseOrderId: order.purchaseOrderId,
    poNumber: formatPoNumber(order.purchaseOrderId),
    supplierName: order.supplierName,
    supplierContactPerson: supplier?.contactPerson ?? null,
    supplierContactDetails: supplier?.contactDetails ?? null,
    supplierAddress: supplier?.address ?? null,
    status: order.status,
    currentVersion: order.currentVersion,
    preparedByName: order.preparedByName,
    approvedByName: order.approvedByName,
    orderedAt: order.orderedAt,
    approvedAt: order.approvedAt,
    deliveryTerms: order.deliveryTerms,
    deliveryAddress: sourceRequest?.deliveryLocation ?? null,
    expectedDeliveryDate: sourceQuote?.expectedDeliveryDate ?? null,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    sourceRequisitionId,
    sourceRfNumber: source?.reference ?? null,
    lines: order.lines.map((line) => ({
      purchaseOrderLineId: line.purchaseOrderLineId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      orderedQty: line.orderedQty,
      unitPrice: line.unitPrice,
      lineTotalCents: lineTotalCents(line.orderedQty, line.unitPrice),
    })),
    totalCents:
      linesTotalCents +
      moneyToCents(order.deliveryFee) -
      moneyToCents(order.discount),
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

/** One purchase request or order in the in-flight pipeline. */
export type PurchasePipelineRef = {
  id: number;
  reference: string;
  status: PurchaseRequisitionStatus | PurchaseOrderStatus;
  statusLabel: string;
  statusTone: FormRow["statusTone"];
  occurredAt: Date;
  /** Set on a PO once the order is placed. */
  orderedAt: Date | null;
};

/** The purchase side of one request for the in-flight stage matrix. */
export type PurchasePipelineRow = {
  requisitionId: number;
  purchaseRequisition: PurchasePipelineRef | null;
  purchaseOrder: PurchasePipelineRef | null;
  orderedQty: string;
  acceptedQty: string;
};

function betterRequisition(
  candidate: PurchaseRequisitionDto,
  current: PurchasePipelineRef,
): boolean {
  if (candidate.status !== "cancelled" && current.status === "cancelled") {
    return true;
  }

  if (candidate.status === "cancelled" && current.status !== "cancelled") {
    return false;
  }

  return candidate.requestedAt.getTime() > current.occurredAt.getTime();
}

function betterOrder(
  candidate: PurchaseOrderDto & { preparedAt: Date },
  current: PurchasePipelineRef,
): boolean {
  if (candidate.status !== "cancelled" && current.status === "cancelled") {
    return true;
  }

  if (candidate.status === "cancelled" && current.status !== "cancelled") {
    return false;
  }

  return (
    candidate.preparedAt.getTime() > current.occurredAt.getTime() ||
    (candidate.preparedAt.getTime() === current.occurredAt.getTime() &&
      candidate.purchaseOrderId > current.id)
  );
}

/**
 * The newest PR and PO per readable request, with ordered and accepted totals.
 * Used by the in-flight composer; the returned map omits requests with no
 * purchase activity.
 */
export async function listPurchasePipelineService(
  actor: AppUser,
): Promise<Map<number, PurchasePipelineRow>> {
  const readable = await readablePurchaseIds(actor);
  const [requests, orders] = await Promise.all([
    findPurchaseRequisitionsForForms(db, {
      purchaseRequisitionIds: readable ? [...readable.requests] : undefined,
      limit: FORM_ROW_LIMIT,
    }),
    findPurchaseOrdersForForms(db, {
      purchaseOrderIds: readable ? [...readable.orders] : undefined,
      limit: FORM_ROW_LIMIT,
    }),
  ]);
  const orderAnchors = await firstSourceRequisitions(
    orders.map((order) => order.purchaseOrderId),
  );

  const pipeline = new Map<number, PurchasePipelineRow>();
  const ensure = (requisitionId: number): PurchasePipelineRow => {
    const existing = pipeline.get(requisitionId);

    if (existing) {
      return existing;
    }

    const row: PurchasePipelineRow = {
      requisitionId,
      purchaseRequisition: null,
      purchaseOrder: null,
      orderedQty: "0.000",
      acceptedQty: "0.000",
    };
    pipeline.set(requisitionId, row);

    return row;
  };

  for (const request of requests) {
    const anchor = requisitionAnchor(request);

    if (anchor === null) {
      continue;
    }

    const row = ensure(anchor);
    const candidate: PurchasePipelineRef = {
      id: request.purchaseRequisitionId,
      reference: formatPrNumber(request.purchaseRequisitionId),
      status: request.status,
      statusLabel: purchaseRequisitionStatusLabels[request.status],
      statusTone: purchaseRequisitionStatusTones[request.status],
      occurredAt: request.requestedAt,
      orderedAt: null,
    };

    if (
      row.purchaseRequisition === null ||
      betterRequisition(request, row.purchaseRequisition)
    ) {
      row.purchaseRequisition = candidate;
    }
  }

  for (const order of orders) {
    const anchor = orderAnchors.get(order.purchaseOrderId);

    if (anchor === undefined) {
      continue;
    }

    const row = ensure(anchor);
    const candidate: PurchasePipelineRef = {
      id: order.purchaseOrderId,
      reference: formatPoNumber(order.purchaseOrderId),
      status: order.status,
      statusLabel: purchaseOrderStatusLabels[order.status],
      statusTone: purchaseOrderStatusTones[order.status],
      occurredAt: order.preparedAt,
      orderedAt: order.orderedAt,
    };

    if (row.purchaseOrder === null || betterOrder(order, row.purchaseOrder)) {
      row.purchaseOrder = candidate;
    }
  }

  const totals = await findPurchaseTotalsByRequisition(db, [...pipeline.keys()]);

  for (const total of totals) {
    const row = pipeline.get(total.requisitionId);

    if (row) {
      row.orderedQty = total.orderedQty;
      row.acceptedQty = total.acceptedQty;
    }
  }

  return pipeline;
}
