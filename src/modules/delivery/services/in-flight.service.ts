import "server-only";

import {
  inFlightStageLabels,
  listUserNamesService,
  type AppRole,
  type AppUser,
  type FormRow,
  type InFlightRow,
  type InFlightStage,
} from "@/modules/core";
import { addQuantities } from "@/modules/inventory";
import {
  listLinkedRequisitionIdsService,
  listPurchasePipelineService,
  type PurchasePipelineRow,
} from "@/modules/purchasing";
import {
  formatRfNumber,
  listLatestRequisitionHistoryService,
  listRequisitionLinesForService,
  listRequisitionsForViewerService,
  requisitionHrefFor,
  requisitionStatusLabels,
} from "@/modules/requisition";
import type { RequisitionLineDto, RequisitionStatus } from "@/modules/requisition";

import { formatQuantity } from "../utils/quantity.util";
import { listDeliveryFormRowsService } from "./delivery.form-rows.service";

const ZERO = "0.000";
const DAY_MS = 24 * 60 * 60 * 1000;

const DONE_STATUSES: readonly RequisitionStatus[] = ["fulfilled", "cancelled", "delivered"];

function sumQuantities(
  lines: readonly RequisitionLineDto[],
  pick: (line: RequisitionLineDto) => string,
): string {
  return lines.reduce((total, line) => addQuantities(total, pick(line)), ZERO);
}

function daysSince(date: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / DAY_MS));
}

function latestDate(...dates: (Date | null | undefined)[]): Date | null {
  let latest: Date | null = null;

  for (const date of dates) {
    if (date && (latest === null || date.getTime() > latest.getTime())) {
      latest = date;
    }
  }

  return latest;
}

function purchaseStage(pipeline: PurchasePipelineRow | undefined): InFlightStage | null {
  const order = pipeline?.purchaseOrder?.status;
  const request = pipeline?.purchaseRequisition?.status;

  if (order && ["placed", "partially_received", "closed"].includes(order)) {
    return "receiving";
  }

  if (order && ["pending_approval", "for_revision", "approved"].includes(order)) {
    return "purchasing";
  }

  if (request === "open" || request === "covered") {
    return "purchasing";
  }

  return null;
}

function stageFor(
  status: RequisitionStatus,
  pipeline: PurchasePipelineRow | undefined,
): InFlightStage {
  if (DONE_STATUSES.includes(status)) {
    return "done";
  }

  if (status === "pending_resolution") {
    return "resolution";
  }

  if (status === "for_delivery" || status === "out_for_delivery") {
    return "delivery";
  }

  const purchase = purchaseStage(pipeline);

  if (purchase) {
    return purchase;
  }

  if (status === "pending_approval" || status === "rejected") {
    return "approval";
  }

  return "stock";
}

function ownerFor(
  status: RequisitionStatus,
  stage: InFlightStage,
  pipeline: PurchasePipelineRow | undefined,
): { role: AppRole | null; action: string } {
  switch (stage) {
    case "approval":
      return status === "rejected"
        ? { role: "requester", action: "Correct and resubmit" }
        : { role: "requisition_approver", action: "Approve or reject" };

    case "stock":
      return {
        role: "inventory_custodian",
        action: "Reserve stock, prepare the AR, or raise a purchase request",
      };

    case "purchasing":
      switch (pipeline?.purchaseOrder?.status) {
        case "pending_approval":
          return { role: "accounting_associate", action: "Review and approve the PO" };
        case "for_revision":
          return { role: "purchasing_staff", action: "Revise the PO" };
        case "approved":
          return { role: "purchasing_staff", action: "Place the order" };
        default:
          return { role: "purchasing_staff", action: "Prepare a purchase order" };
      }

    case "receiving":
      return {
        role: "inventory_custodian",
        action: "Receive and inspect the delivery",
      };

    case "delivery":
      return status === "for_delivery"
        ? { role: "inventory_manager", action: "Set For Delivery" }
        : { role: "delivery_operations", action: "Deliver and sign the AR" };

    case "resolution":
      return { role: "requisition_approver", action: "Resolve the discrepancy" };

    case "done":
      return status === "delivered"
        ? { role: "requisition_approver", action: "Mark the request fulfilled" }
        : { role: null, action: "—" };
  }
}

function deliveryStageDate(
  stage: InFlightStage,
  pipeline: PurchasePipelineRow | undefined,
  rows: readonly FormRow[],
  historyDate: Date,
): Date {
  if (stage === "purchasing") {
    return latestDate(
      historyDate,
      pipeline?.purchaseRequisition?.occurredAt,
      pipeline?.purchaseOrder?.occurredAt,
    )!;
  }

  if (stage === "receiving") {
    return latestDate(
      historyDate,
      pipeline?.purchaseOrder?.orderedAt ?? pipeline?.purchaseOrder?.occurredAt,
    )!;
  }

  if (stage === "delivery" || stage === "resolution") {
    return latestDate(
      historyDate,
      ...rows.map((row) => row.occurredAt),
    )!;
  }

  return historyDate;
}

function resolutionFor(rows: readonly FormRow[]): {
  summary: string;
  date: Date | null;
} {
  const rdr = rows
    .filter((row) => row.formType === "internal_discrepancy")
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  const returns = rows
    .filter((row) => row.formType === "return")
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

  const pendingRdr = rdr.find((row) => row.statusLabel === "Pending Resolution");
  const awaitingReturn = returns.find((row) => row.statusLabel === "Awaiting inspection");

  if (pendingRdr) {
    return { summary: `${pendingRdr.reference} · Pending Resolution`, date: pendingRdr.occurredAt };
  }

  if (awaitingReturn) {
    return {
      summary: `${awaitingReturn.reference} · Awaiting inspection`,
      date: awaitingReturn.occurredAt,
    };
  }

  const latest = [...rdr, ...returns].sort(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
  )[0];

  return latest
    ? { summary: `${latest.reference} · ${latest.statusLabel}`, date: latest.occurredAt }
    : { summary: "None", date: null };
}

/**
 * The in-flight stage matrix: one row per request the actor may read, with
 * the purchase, receiving, delivery, and resolution state next to it. Every
 * figure is derived from existing records (FORMS_ACCESS plan section 7.4).
 */
export async function listInFlightRowsService(actor: AppUser): Promise<InFlightRow[]> {
  const linkedRequisitionIds = await listLinkedRequisitionIdsService(actor);
  const requests = await listRequisitionsForViewerService(
    actor,
    linkedRequisitionIds,
  );

  if (requests.length === 0) {
    return [];
  }

  const requisitionIds = requests.map((request) => request.requisitionId);
  const [lines, histories, pipeline, deliveryRows, approverNames] = await Promise.all([
    listRequisitionLinesForService(requisitionIds),
    listLatestRequisitionHistoryService(requisitionIds),
    listPurchasePipelineService(actor),
    listDeliveryFormRowsService(actor),
    listUserNamesService(
      requests
        .map((request) => request.approverId)
        .filter((id): id is number => id !== null),
    ),
  ]);

  const linesByRequest = new Map<number, RequisitionLineDto[]>();
  for (const line of lines) {
    const list = linesByRequest.get(line.requisitionId) ?? [];
    list.push(line);
    linesByRequest.set(line.requisitionId, list);
  }

  const historyByRequest = new Map(
    histories.map((history) => [history.requisitionId, history]),
  );
  const deliveryByRequest = new Map<number, FormRow[]>();
  for (const row of deliveryRows) {
    if (row.anchorRequisitionId === null) {
      continue;
    }

    const list = deliveryByRequest.get(row.anchorRequisitionId) ?? [];
    list.push(row);
    deliveryByRequest.set(row.anchorRequisitionId, list);
  }
  const approverNameById = new Map(
    approverNames.map((user) => [user.userId, user.fullName]),
  );
  const now = new Date();

  return requests.map((request) => {
    const requestLines = linesByRequest.get(request.requisitionId) ?? [];
    const requestDelivery = deliveryByRequest.get(request.requisitionId) ?? [];
    const requestPipeline = pipeline.get(request.requisitionId);
    const history = historyByRequest.get(request.requisitionId);
    const historyDate = history?.changedAt ?? request.submittedAt;
    const stage = stageFor(request.status, requestPipeline);
    const { role, action } = ownerFor(request.status, stage, requestPipeline);
    const resolved = resolutionFor(requestDelivery);
    const acknowledgementReceipt = requestDelivery
      .filter((row) => row.formType === "acknowledgement_receipt")
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0];
    const stageDate = deliveryStageDate(stage, requestPipeline, requestDelivery, historyDate);

    return {
      key: `requisition:${request.requisitionId}`,
      requisitionId: request.requisitionId,
      rfNumber: formatRfNumber(request.requisitionId, request.submittedAt),
      isUrgent: request.isUrgent,
      requesterName: request.requesterName,
      submittedAt: request.submittedAt,
      daysOpen: daysSince(request.submittedAt, now),
      approvalStatus: requisitionStatusLabels[request.status],
      approverName:
        request.approverId === null
          ? null
          : (approverNameById.get(request.approverId) ?? null),
      stockSummary: `${formatQuantity(
        sumQuantities(requestLines, (line) => line.reservedQty),
      )} reserved / ${formatQuantity(
        sumQuantities(requestLines, (line) => line.approvedQty),
      )} approved`,
      purchaseRequisition: requestPipeline?.purchaseRequisition ?? null,
      purchaseOrder: requestPipeline?.purchaseOrder ?? null,
      receivingSummary: requestPipeline
        ? `${formatQuantity(requestPipeline.acceptedQty)} accepted / ${formatQuantity(
            requestPipeline.orderedQty,
          )} ordered`
        : "Not ordered",
      deliverySummary: `${formatQuantity(
        sumQuantities(requestLines, (line) => line.dispatchedQty),
      )} dispatched / ${formatQuantity(
        sumQuantities(requestLines, (line) => line.unissuedQty),
      )} remaining`,
      acknowledgementReceipt:
        acknowledgementReceipt === undefined
          ? "Not prepared"
          : acknowledgementReceipt.statusLabel === "Signed"
            ? "Signed"
            : "Pending",
      resolutionSummary: resolved.summary,
      stage,
      stageLabel: inFlightStageLabels[stage],
      currentOwnerRole: role,
      nextAction: action,
      daysInStage: daysSince(stageDate, now),
      href: requisitionHrefFor(actor, request, linkedRequisitionIds),
    };
  });
}
