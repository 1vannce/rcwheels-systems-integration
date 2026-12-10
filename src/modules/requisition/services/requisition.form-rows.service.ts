import "server-only";

import { db } from "@/db";
import type { AppRole, AppUser, FormRow } from "@/modules/core";

import {
  findAcknowledgementReceiptFormHeaders,
  findAcknowledgementReceiptPrintHeader,
  findAcknowledgementReceiptRequisitionId,
  findRequisitionFormHeaders,
  findRequisitionFormHeadersByIds,
  findRequisitionIdsInScope,
  type AcknowledgementReceiptFormHeader,
  type RequisitionFormHeader,
  type RequisitionFormScope,
} from "../repositories/requisition.form-row.repository";
import {
  findLatestRequisitionHistoryFor,
  findRequisitionById,
  findRequisitionLines,
  findRequisitionLinesFor,
} from "../repositories/requisition.repository";
import type {
  AcknowledgementReceiptPrintDto,
  RequisitionPrintDto,
} from "../types/requisition.print.type";
import {
  DELIVERY_VISIBLE_STATUSES,
  type RequisitionDto,
  type RequisitionListItemDto,
} from "../types/requisition.dto";
import { formatArNumber } from "../utils/ar-number.util";
import { formatRfNumber } from "../utils/rf-number.util";
import {
  requisitionFormStatusTones,
  requisitionStatusLabels,
  requisitionWaitingRoles,
} from "../utils/requisition-status.util";
import { canViewRequisitionUtil as canViewRequisition } from "./utils/requisition.can-view-requisition.util";

// Read-only form rows for the register, related-forms tables, and any future
// work list. Each row is built already filtered for the viewer; no page has to
// re-check access (FORMS_ACCESS plan section 4).

const FORM_ROW_LIMIT = 100;

/** Roles that already work the delivery chain and may read every AR. */
const ACKNOWLEDGEMENT_RECEIPT_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "delivery_operations",
  "system_administrator",
]);

/** Roles that read every request under canViewRequisitionUtil. */
const REQUEST_OVERSIGHT_ROLES = new Set<AppRole>([
  "requisition_approver",
  "inventory_custodian",
  "inventory_manager",
  "system_administrator",
]);

/** How a viewer reaches a request: its own page, or the linked print sheet. */
export type RequisitionReadAccess = { canView: boolean; linked: boolean };

/** A source RF reference with the link this viewer may follow, if any. */
export type RequisitionSourceLink = { reference: string; href: string | null };

const ownerAccess: RequisitionReadAccess = { canView: true, linked: false };

/**
 * canViewRequisitionUtil as query filters, so the row cap counts readable rows
 * only. Null means every request. Callers still apply the util to each row.
 */
function readScope(
  actor: AppUser,
  linkedRequisitionIds: Iterable<number> = [],
): RequisitionFormScope | null {
  if (REQUEST_OVERSIGHT_ROLES.has(actor.role)) {
    return null;
  }

  return {
    userId: actor.userId,
    statuses: actor.role === "delivery_operations" ? DELIVERY_VISIBLE_STATUSES : [],
    requisitionIds: [...linkedRequisitionIds],
  };
}

function requestHref(requisitionId: number, access: RequisitionReadAccess): string | null {
  if (access.canView) {
    return `/requisitions/${requisitionId}`;
  }

  return access.linked ? `/requisitions/${requisitionId}/print` : null;
}

/**
 * The link this viewer may follow for one request: its own page, its read-only
 * print sheet when access comes through a linked PR/PO, or null. This is the
 * one rule the register, related-forms tables, and in-flight table use, so a
 * linked reader never lands on a request page they cannot open.
 */
export function requisitionHrefFor(
  actor: AppUser,
  request: RequisitionDto,
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
): string | null {
  return requestHref(request.requisitionId, {
    canView: canViewRequisition(actor, request),
    linked: linkedRequisitionIds.has(request.requisitionId),
  });
}

function participants(...ids: readonly (number | null)[]): number[] {
  return [...new Set(ids.filter((id): id is number => id !== null))];
}

/**
 * One RF as a register row. A linked reader (Purchasing or Accounting through
 * a PR/PO) cannot open the request page, so the row opens the print sheet.
 */
export function toRequisitionFormRow(
  row: RequisitionFormHeader,
  access: RequisitionReadAccess = ownerAccess,
): FormRow {
  const printHref = `/requisitions/${row.requisitionId}/print`;

  return {
    key: `requisition:${row.requisitionId}`,
    formType: "requisition",
    reference: formatRfNumber(row.requisitionId, row.submittedAt),
    title: row.purpose,
    module: "Requisition",
    sourceReference: null,
    sourceHref: null,
    ownerName: row.submittedByName,
    participantUserIds: participants(row.submittedBy, row.requestedForUserId),
    occurredAt: row.submittedAt,
    statusLabel: requisitionStatusLabels[row.status],
    statusTone: requisitionFormStatusTones[row.status],
    quantitySummary: `${row.lineCount} line${row.lineCount === 1 ? "" : "s"}`,
    valueCents: null,
    href: access.canView ? `/requisitions/${row.requisitionId}` : printHref,
    printHref,
    waitingForRoles: requisitionWaitingRoles[row.status],
    anchorRequisitionId: row.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

/**
 * One acknowledgement receipt as a register row. Its source link follows the
 * viewer's access to the request; delivery staff who may not open the request
 * see the reference without a link.
 */
export function toAcknowledgementReceiptFormRow(
  row: AcknowledgementReceiptFormHeader,
  access: RequisitionReadAccess = ownerAccess,
): FormRow {
  const rfNumber = formatRfNumber(row.requisitionId, row.requisitionSubmittedAt);
  const printHref = `/delivery/ars/${row.acknowledgementReceiptId}/print`;

  return {
    key: `acknowledgement_receipt:${row.acknowledgementReceiptId}`,
    formType: "acknowledgement_receipt",
    reference: formatArNumber(row.acknowledgementReceiptId),
    title: `Acknowledgement receipt for ${rfNumber}`,
    module: "Delivery",
    sourceReference: rfNumber,
    sourceHref: requestHref(row.requisitionId, access),
    ownerName: row.preparedByName,
    participantUserIds: participants(
      row.preparedBy,
      row.submittedBy,
      row.requestedForUserId,
    ),
    occurredAt: row.preparedAt,
    statusLabel:
      row.signedAt !== null
        ? "Signed"
        : row.dispatchStatus === "dispatched"
          ? "Dispatched"
          : row.dispatchStatus === "for_delivery"
            ? "For Delivery"
            : "Prepared",
    statusTone:
      row.signedAt !== null
        ? "done"
        : row.dispatchStatus === "dispatched"
          ? "active"
          : "waiting",
    quantitySummary: `${row.lineCount} line${row.lineCount === 1 ? "" : "s"}`,
    valueCents: null,
    href: access.canView ? `/requisitions/${row.requisitionId}` : printHref,
    printHref,
    waitingForRoles:
      row.signedAt !== null
        ? []
        : row.dispatchStatus === "dispatched"
          ? ["requester"]
          : row.dispatchStatus === "for_delivery"
            ? ["inventory_custodian"]
            : ["inventory_manager"],
    anchorRequisitionId: row.requisitionId,
    anchorPurchaseOrderId: null,
  };
}

/** Requests the actor may read, newest first. */
export async function listRequisitionsForViewerService(
  actor: AppUser,
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
): Promise<RequisitionListItemDto[]> {
  const requests = await findRequisitionFormHeaders(db, {
    scope: readScope(actor, linkedRequisitionIds),
    limit: FORM_ROW_LIMIT,
  });

  return requests.filter(
    (request) =>
      canViewRequisition(actor, request) ||
      linkedRequisitionIds.has(request.requisitionId),
  );
}

/**
 * Every request id the actor may read, or null when the actor reads every
 * request. Higher modules use it to scope their own queries before the cap.
 */
export async function listReadableRequisitionIdsService(
  actor: AppUser,
): Promise<Set<number> | null> {
  const scope = readScope(actor);

  if (scope === null) {
    return null;
  }

  return new Set(await findRequisitionIdsInScope(db, scope));
}

/**
 * RF rows for the register. `linkedRequisitionIds` is the server-computed set
 * that purchasing and accounting may read through a linked PR/PO.
 */
export async function listRequisitionFormRowsService(
  actor: AppUser,
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
): Promise<FormRow[]> {
  const requests = await findRequisitionFormHeaders(db, {
    scope: readScope(actor, linkedRequisitionIds),
    limit: FORM_ROW_LIMIT,
  });

  return toVisibleRequisitionRows(actor, requests, linkedRequisitionIds);
}

/**
 * RF rows for a known set of requests, such as the source RFs on a purchase
 * order's related-forms table. Unreadable ids are dropped.
 */
export async function listRequisitionFormRowsByIdsService(
  actor: AppUser,
  requisitionIds: readonly number[],
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
): Promise<FormRow[]> {
  const requests = await findRequisitionFormHeadersByIds(db, requisitionIds);

  return toVisibleRequisitionRows(actor, requests, linkedRequisitionIds);
}

function toVisibleRequisitionRows(
  actor: AppUser,
  requests: readonly RequisitionFormHeader[],
  linkedRequisitionIds: ReadonlySet<number>,
): FormRow[] {
  return requests.flatMap((request) => {
    const access = {
      canView: canViewRequisition(actor, request),
      linked: linkedRequisitionIds.has(request.requisitionId),
    };

    return access.canView || access.linked ? [toRequisitionFormRow(request, access)] : [];
  });
}

/**
 * AR rows the actor may read. Delivery and stock staff see every AR; everyone
 * else needs the anchor RF, or a linked PR/PO that the caller vouches for.
 * A requisition id narrows it to one request's chain.
 */
export async function listAcknowledgementReceiptFormRowsService(
  actor: AppUser,
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
  requisitionId?: number,
): Promise<FormRow[]> {
  const everyReceipt = ACKNOWLEDGEMENT_RECEIPT_ROLES.has(actor.role);
  const receipts = await findAcknowledgementReceiptFormHeaders(db, {
    requisitionId,
    scope: everyReceipt ? null : readScope(actor, linkedRequisitionIds),
    limit: FORM_ROW_LIMIT,
  });

  if (receipts.length === 0) {
    return [];
  }

  const requisitions = await findRequisitionFormHeadersByIds(
    db,
    receipts.map((receipt) => receipt.requisitionId),
  );
  const byId = new Map(requisitions.map((request) => [request.requisitionId, request]));

  return receipts.flatMap((receipt) => {
    const request = byId.get(receipt.requisitionId);
    const access = {
      canView: request ? canViewRequisition(actor, request) : false,
      linked: linkedRequisitionIds.has(receipt.requisitionId),
    };

    return everyReceipt || access.canView || access.linked
      ? [toAcknowledgementReceiptFormRow(receipt, access)]
      : [];
  });
}

/** The RF and AR rows for one request's related-forms table. */
export async function listRequisitionChainRowsService(
  actor: AppUser,
  requisitionId: number,
): Promise<FormRow[]> {
  const [request] = await findRequisitionFormHeadersByIds(db, [requisitionId]);

  if (!request || !canViewRequisition(actor, request)) {
    return [];
  }

  const receipts = await findAcknowledgementReceiptFormHeaders(db, {
    requisitionId,
    limit: FORM_ROW_LIMIT,
  });

  return [
    toRequisitionFormRow(request),
    ...receipts.map((receipt) => toAcknowledgementReceiptFormRow(receipt)),
  ];
}

/**
 * The RF number and the link this viewer may follow for each request, for
 * rows in higher modules that name their source RF.
 */
export async function listRequisitionSourceLinksService(
  actor: AppUser,
  requisitionIds: readonly number[],
  linkedRequisitionIds: ReadonlySet<number> = new Set(),
): Promise<Map<number, RequisitionSourceLink>> {
  const requests = await findRequisitionFormHeadersByIds(db, requisitionIds);

  return new Map(
    requests.map((request) => [
      request.requisitionId,
      {
        reference: formatRfNumber(request.requisitionId, request.submittedAt),
        href: requisitionHrefFor(actor, request, linkedRequisitionIds),
      },
    ]),
  );
}

/** Batch record access for the register and in-flight composers. */
export async function canViewRequisitionsService(
  actor: AppUser,
  requisitionIds: readonly number[],
): Promise<Set<number>> {
  const requests = await findRequisitionFormHeadersByIds(db, requisitionIds);

  return new Set(
    requests
      .filter((request) => canViewRequisition(actor, request))
      .map((request) => request.requisitionId),
  );
}

/** The printable Requisition Form, or null when the actor may not read it. */
export async function getRequisitionPrintService(
  actor: AppUser,
  requisitionId: number,
  linkedPurchaseAccess = false,
): Promise<RequisitionPrintDto | null> {
  const request = await findRequisitionById(db, requisitionId);

  if (!request) {
    return null;
  }

  if (!canViewRequisition(actor, request) && !linkedPurchaseAccess) {
    return null;
  }

  const lines = await findRequisitionLines(db, requisitionId);

  return {
    requisitionId: request.requisitionId,
    rfNumber: formatRfNumber(request.requisitionId, request.submittedAt),
    submittedAt: request.submittedAt,
    submittedByName: request.submittedByName,
    requesterName: request.requesterName,
    purpose: request.purpose,
    deliveryDate: request.deliveryDate,
    deliveryLocation: request.deliveryLocation,
    isUrgent: request.isUrgent,
    status: request.status,
    lines: lines.map((line) => ({
      requisitionLineId: line.requisitionLineId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      requestedQty: line.requestedQty,
      approvedQty: line.approvedQty,
      cancelledQty: line.cancelledQty,
    })),
  };
}

/**
 * The printable Acknowledgement Receipt, or null when the actor may not read
 * it. Purchasing and Accounting open it only through a linked PR/PO.
 */
export async function getAcknowledgementReceiptPrintService(
  actor: AppUser,
  acknowledgementReceiptId: number,
  linkedPurchaseAccess = false,
): Promise<AcknowledgementReceiptPrintDto | null> {
  const receipt = await findAcknowledgementReceiptPrintHeader(
    db,
    acknowledgementReceiptId,
  );

  if (!receipt) {
    return null;
  }

  const request = await findRequisitionById(db, receipt.requisitionId);

  if (!request) {
    return null;
  }

  if (
    !canViewRequisition(actor, request) &&
    !linkedPurchaseAccess &&
    !ACKNOWLEDGEMENT_RECEIPT_ROLES.has(actor.role)
  ) {
    return null;
  }

  return {
    ...receipt,
    arNumber: formatArNumber(receipt.acknowledgementReceiptId),
    rfNumber: formatRfNumber(receipt.requisitionId, receipt.requisitionSubmittedAt),
  };
}

/** The request behind an AR, so the route can compute linked-purchase access. */
export async function getAcknowledgementReceiptRequisitionIdService(
  acknowledgementReceiptId: number,
): Promise<number | null> {
  return findAcknowledgementReceiptRequisitionId(db, acknowledgementReceiptId);
}

/** RF lines for several requests, for a batch stage view. */
export async function listRequisitionLinesForService(
  requisitionIds: readonly number[],
) {
  return findRequisitionLinesFor(db, requisitionIds);
}

/** The latest status change per request, for the in-flight stage matrix. */
export async function listLatestRequisitionHistoryService(
  requisitionIds: readonly number[],
) {
  return findLatestRequisitionHistoryFor(db, requisitionIds);
}
