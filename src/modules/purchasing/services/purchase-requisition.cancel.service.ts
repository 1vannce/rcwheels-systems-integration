import "server-only";

import {
  BlockedActionError,
  notifyRoles,
  recordAudit,
  runBusinessEvent,
  type AppUser,
} from "@/modules/core";

import {
  findLinkedPurchaseOrderStatuses,
  findPurchaseRequisitionCoverage,
  findPurchaseRequisitionRequisitionIds,
  lockPurchaseRequisitionForOrder,
  setPurchaseRequisitionStatus,
} from "../repositories/purchase-requisition.repository";
import type { CancelPurchaseRequisitionDto } from "../schemas/purchase-requisition.dto";
import type { PurchaseOrderStatus } from "../types/purchasing.dto";

const CANCELLATION_BLOCKING_STATUSES: readonly PurchaseOrderStatus[] = [
  "pending_approval",
  "for_revision",
  "approved",
  "placed",
  "partially_received",
];

const blockingStatusLabels: Partial<Record<PurchaseOrderStatus, string>> = {
  pending_approval: "Pending Approval",
  for_revision: "For Revision",
  approved: "Approved",
  placed: "Placed",
  partially_received: "Partially Received",
};

function blocked(
  purchaseRequisitionId: number,
  message: string,
  details: Record<string, unknown>,
): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "purchase_requisitions",
    entityId: purchaseRequisitionId,
    action: "purchase_requisition.cancel",
    details,
  });
}

/**
 * Purchasing Staff close an open PR whose demand no longer needs buying.
 *
 * The PR becomes cancelled and leaves the purchasing queue. No PO, requisition,
 * or stock balance changes: an active PO must be discarded, settled, or
 * cancelled first, and requisition cancellation remains a separate feature.
 * The row lock serializes this with the PO services that claim PR demand.
 */
export async function cancelPurchaseRequisitionService(
  actor: AppUser,
  dto: CancelPurchaseRequisitionDto,
): Promise<{ requisitionId: number | null }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "purchasing_staff") {
      throw blocked(
        dto.purchaseRequisitionId,
        "Only Purchasing Staff can cancel a purchase request.",
        { purchaseRequisitionId: dto.purchaseRequisitionId },
      );
    }

    const purchaseRequisition = await lockPurchaseRequisitionForOrder(
      tx,
      dto.purchaseRequisitionId,
    );

    if (!purchaseRequisition) {
      throw blocked(
        dto.purchaseRequisitionId,
        "The purchase request no longer exists.",
        { purchaseRequisitionId: dto.purchaseRequisitionId },
      );
    }

    if (purchaseRequisition.status === "cancelled") {
      throw blocked(
        dto.purchaseRequisitionId,
        "This purchase request was already cancelled.",
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          status: purchaseRequisition.status,
        },
      );
    }

    if (purchaseRequisition.status === "covered") {
      throw blocked(
        dto.purchaseRequisitionId,
        "This purchase request is already covered by purchase orders and cannot be cancelled.",
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          status: purchaseRequisition.status,
        },
      );
    }

    const reason = dto.reason.trim();

    if (reason.length < 3) {
      throw blocked(
        dto.purchaseRequisitionId,
        "Give a reason for cancelling the purchase request.",
        { purchaseRequisitionId: dto.purchaseRequisitionId },
      );
    }

    const linkedOrders = await findLinkedPurchaseOrderStatuses(
      tx,
      dto.purchaseRequisitionId,
    );
    const blockingOrder = linkedOrders.find((order) =>
      CANCELLATION_BLOCKING_STATUSES.includes(order.status),
    );

    if (blockingOrder) {
      throw blocked(
        dto.purchaseRequisitionId,
        `Purchase order #${blockingOrder.purchaseOrderId} is ${
          blockingStatusLabels[blockingOrder.status] ?? blockingOrder.status
        }. Discard or settle it before cancelling this purchase request.`,
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          blockingPurchaseOrderId: blockingOrder.purchaseOrderId,
          blockingPurchaseOrderStatus: blockingOrder.status,
          linkedPurchaseOrders: linkedOrders,
        },
      );
    }

    const [coverage, requisitionIds] = await Promise.all([
      findPurchaseRequisitionCoverage(tx, dto.purchaseRequisitionId),
      findPurchaseRequisitionRequisitionIds(tx, dto.purchaseRequisitionId),
    ]);
    const requisitionId = requisitionIds[0] ?? null;

    await setPurchaseRequisitionStatus(
      tx,
      dto.purchaseRequisitionId,
      "cancelled",
    );
    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "purchase_requisitions",
      entityId: dto.purchaseRequisitionId,
      action: "purchase_requisition.cancel",
      details: {
        previousStatus: purchaseRequisition.status,
        reason,
        requisitionId,
        linkedPurchaseOrders: linkedOrders,
        coverage: coverage.map((line) => ({
          purchaseRequisitionLineId: line.purchaseRequisitionLineId,
          requestedQty: line.requestedQty,
          committedQty: line.committedQty,
          draftQty: line.draftQty,
          remainingQty: line.remainingQty,
        })),
      },
    });

    await notifyRoles(
      tx,
      ["inventory_custodian"],
      {
        type: "purchase_requisition_cancelled",
        message: `Purchase request #${dto.purchaseRequisitionId} was cancelled by Purchasing Staff. No purchase order, requisition, or stock quantity changed.`,
        ...(requisitionId === null ? {} : { requisitionId }),
      },
      actor.userId,
    );

    return { requisitionId };
  });
}
