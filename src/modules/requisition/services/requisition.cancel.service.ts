import "server-only";

import { notifyUsers, recordAudit, runBusinessEvent, type AppUser } from "@/modules/core";
import {
  addQuantities,
  compareQuantities,
  releaseReservation,
  subtractQuantities,
} from "@/modules/inventory";

import {
  addCancelledQty,
  countOpenDiscrepancies,
  findActiveReservationsForLine,
  findForDeliveryDispatchByRequisition,
  findPreparedDispatchByRequisition,
  findRequisitionLines,
  insertRequisitionStatusHistory,
  lockRequisition,
  updateRequisitionStatus,
} from "../repositories/requisition.repository";
import type { CancelRequisitionDto } from "../schemas/requisition.dto";
import type { RequisitionStatus } from "../types/requisition.dto";
import { actionBlockedUtil as blocked } from "./utils/requisition.action-blocker.util";

const CANCELLED_NOTIFICATION = "requisition_cancelled";

const CANCELLABLE_STATUSES: readonly RequisitionStatus[] = [
  "pending_approval",
  "rejected",
  "approved",
  "awaiting_stock",
  "out_for_delivery",
];

/**
 * Cancels a requisition or its remaining unissued balance (BR-RQ-13).
 *
 * Releases any active stock reservations so usable stock is not trapped, and
 * sets the header to `cancelled` (or `delivered` when some items were already
 * accepted so the approver can mark it `fulfilled`, per BR-RQ-11).
 * Cancelling a requisition never cancels a purchase order.
 */
export async function cancelRequisitionService(
  actor: AppUser,
  dto: CancelRequisitionDto,
): Promise<{ status: RequisitionStatus }> {
  const action = "requisition.cancel";

  return runBusinessEvent(actor.userId, async (tx) => {
    const locked = await lockRequisition(tx, dto.requisitionId);

    if (!locked) {
      throw blocked("The request no longer exists.", action, { requisitionId: dto.requisitionId });
    }

    if (locked.approverId === null) {
      throw blocked("This request has no assigned approver.", action, {
        requisitionId: dto.requisitionId,
      });
    }

    if (locked.approverId !== actor.userId) {
      throw blocked("Only the assigned approver can cancel this request.", action, {
        requisitionId: dto.requisitionId,
      });
    }

    if (!CANCELLABLE_STATUSES.includes(locked.status)) {
      throw blocked("This request cannot be cancelled in its current status.", action, {
        requisitionId: dto.requisitionId,
        status: locked.status,
      });
    }

    if ((await countOpenDiscrepancies(tx, dto.requisitionId)) > 0) {
      throw blocked("Resolve open requester discrepancy reports before cancelling.", action, {
        requisitionId: dto.requisitionId,
      });
    }

    if (
      (await findPreparedDispatchByRequisition(tx, dto.requisitionId)) ||
      (await findForDeliveryDispatchByRequisition(tx, dto.requisitionId))
    ) {
      throw blocked(
        "A request with a prepared or For Delivery acknowledgement receipt cannot be cancelled.",
        action,
        { requisitionId: dto.requisitionId },
      );
    }

    const lines = await findRequisitionLines(tx, dto.requisitionId);

    const hasInTransit = lines.some((line) => {
      const inTransit = subtractQuantities(
        subtractQuantities(line.dispatchedQty, line.acceptedQty),
        line.returnedQty,
      );

      return compareQuantities(inTransit, "0") > 0;
    });

    if (hasInTransit) {
      throw blocked(
        "Items currently out for delivery cannot be cancelled until accepted or returned.",
        action,
        { requisitionId: dto.requisitionId },
      );
    }

    let releasedReservations = 0;

    for (const line of lines) {
      const reservations = await findActiveReservationsForLine(tx, line.requisitionLineId);

      for (const reservation of reservations) {
        await releaseReservation(tx, { reservationId: reservation.reservationId });
        releasedReservations += 1;
      }

      const settledQty = addQuantities(line.acceptedQty, line.cancelledQty);
      const remainingApproved = subtractQuantities(line.approvedQty, settledQty);

      if (compareQuantities(remainingApproved, "0") > 0) {
        await addCancelledQty(tx, line.requisitionLineId, remainingApproved);
      }
    }

    const hasAcceptedItems = lines.some((line) => compareQuantities(line.acceptedQty, "0") > 0);
    const toStatus: RequisitionStatus = hasAcceptedItems ? "delivered" : "cancelled";

    await updateRequisitionStatus(tx, dto.requisitionId, toStatus);
    await insertRequisitionStatusHistory(tx, {
      requisitionId: dto.requisitionId,
      changedBy: actor.userId,
      fromStatus: locked.status,
      toStatus,
      reason: dto.reason,
    });

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "requisitions",
      entityId: dto.requisitionId,
      action,
      details: {
        fromStatus: locked.status,
        toStatus,
        reason: dto.reason,
        releasedReservations,
      },
    });

    await notifyUsers(tx, [locked.submittedBy], {
      type: CANCELLED_NOTIFICATION,
      message: hasAcceptedItems
        ? `Remaining balance on Request #${dto.requisitionId} was cancelled: ${dto.reason}`
        : `Request #${dto.requisitionId} was cancelled: ${dto.reason}`,
      requisitionId: dto.requisitionId,
    });

    return { status: toStatus };
  });
}
