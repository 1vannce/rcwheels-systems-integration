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

const APPROVER_CANCELLABLE_STATUSES: readonly RequisitionStatus[] = [
  "pending_approval",
  "rejected",
  "approved",
  "awaiting_stock",
  "out_for_delivery",
];

const REQUESTER_CANCELLABLE_STATUSES: readonly RequisitionStatus[] = [
  "pending_approval",
  "rejected",
];

/**
 * Cancels a requisition or its remaining unissued balance (BR-RQ-13).
 *
 * - The assigned Requisition Approver may cancel a request (or remaining
 *   unissued balance), releasing any active reservations so usable stock is not
 *   trapped.
 * - The submitting Requester may withdraw their own Pending Approval or
 *   Rejected request before stock is reserved or issued.
 *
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

    const isAssignedApprover =
      actor.role === "requisition_approver" && locked.approverId === actor.userId;
    const isSubmitter = actor.role === "requester" && locked.submittedBy === actor.userId;

    if (!isAssignedApprover && !isSubmitter) {
      throw blocked(
        "Only the assigned approver or the submitting requester can cancel this request.",
        action,
        { requisitionId: dto.requisitionId },
      );
    }

    if (isSubmitter && !REQUESTER_CANCELLABLE_STATUSES.includes(locked.status)) {
      throw blocked("Only the assigned approver can cancel an approved request.", action, {
        requisitionId: dto.requisitionId,
        status: locked.status,
      });
    }

    if (!APPROVER_CANCELLABLE_STATUSES.includes(locked.status)) {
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

    const notifyRecipient = isSubmitter ? locked.approverId : locked.submittedBy;

    if (notifyRecipient !== null) {
      await notifyUsers(tx, [notifyRecipient], {
        type: CANCELLED_NOTIFICATION,
        message: hasAcceptedItems
          ? `Remaining balance on Request #${dto.requisitionId} was cancelled: ${dto.reason}`
          : `Request #${dto.requisitionId} was cancelled: ${dto.reason}`,
        requisitionId: dto.requisitionId,
      });
    }

    return { status: toStatus };
  });
}
