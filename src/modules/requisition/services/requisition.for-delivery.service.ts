import "server-only";

import { db } from "@/db";
import { notifyRoles, recordAudit, runBusinessEvent, type AppUser } from "@/modules/core";

import {
  findPreparedDispatchByRequisition,
  findRequisitionsWaitingForDeliveryGate,
  insertRequisitionStatusHistory,
  lockRequisition,
  updateDispatchStatus,
  updateRequisitionStatus,
} from "../repositories/requisition.repository";
import type { SetForDeliveryDto } from "../schemas/requisition.dto";
import {
  AR_PREPARABLE_STATUSES,
  type RequisitionQueueItemDto,
} from "../types/requisition.dto";
import { attachLinesToRequisitions } from "./requisition.lists.service";
import { actionBlockedUtil as blocked } from "./utils/requisition.action-blocker.util";

/** Defines how many rows the delivery gate list returns before it needs paging. */
const REQUEST_LIST_LIMIT = 100;

/**
 * Inventory Control Manager gate that approves a prepared AR and moves the
 * request to For Delivery (BR-RQ-10, PLAN decision 5).
 *
 * Only `inventory_manager` may authorize For Delivery; the Custodian cannot
 * release the dispatch until this gate passes. Stock is still not deducted
 * here—the Custodian deducts stock once at physical dispatch (BR-IN-04).
 */
export async function setForDeliveryService(
  actor: AppUser,
  dto: SetForDeliveryDto,
): Promise<{ dispatchId: number }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "inventory_manager") {
      throw blocked(
        "Only the Inventory Control Manager can set a request For Delivery.",
        "requisition.set-for-delivery",
        dto,
      );
    }

    const locked = await lockRequisition(tx, dto.requisitionId);

    if (!locked) {
      throw blocked("The request no longer exists.", "requisition.set-for-delivery", dto);
    }

    if (locked.status === "for_delivery") {
      throw blocked(
        "This request is already set For Delivery.",
        "requisition.set-for-delivery",
        { requisitionId: dto.requisitionId, status: locked.status },
      );
    }

    if (!(AR_PREPARABLE_STATUSES as readonly string[]).includes(locked.status)) {
      throw blocked(
        locked.status === "pending_resolution"
          ? "Resolve open requester discrepancies before setting this request For Delivery."
          : "This request cannot be set For Delivery in its current status.",
        "requisition.set-for-delivery",
        { requisitionId: dto.requisitionId, status: locked.status },
      );
    }

    const dispatch = await findPreparedDispatchByRequisition(tx, dto.requisitionId);

    if (!dispatch) {
      throw blocked(
        "No prepared acknowledgement receipt is waiting for delivery approval on this request.",
        "requisition.set-for-delivery",
        dto,
      );
    }

    await updateDispatchStatus(tx, dispatch.dispatchId, "for_delivery");
    await updateRequisitionStatus(tx, dto.requisitionId, "for_delivery");
    await insertRequisitionStatusHistory(tx, {
      requisitionId: dto.requisitionId,
      changedBy: actor.userId,
      fromStatus: locked.status,
      toStatus: "for_delivery",
      reason: "Approved For Delivery by Inventory Control Manager",
    });

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "requisitions",
      entityId: dto.requisitionId,
      action: "requisition.set-for-delivery",
      details: { dispatchId: dispatch.dispatchId },
    });

    await notifyRoles(
      tx,
      ["inventory_custodian", "delivery_operations"],
      {
        type: "requisition_for_delivery",
        message: `Request #${dto.requisitionId} has been set For Delivery and is ready for dispatch.`,
        requisitionId: dto.requisitionId,
      },
      actor.userId,
    );

    return { dispatchId: dispatch.dispatchId };
  });
}

/** Requests with a prepared AR awaiting the Inventory Manager's For Delivery gate. */
export async function listWaitingForDeliveryGateService(): Promise<RequisitionQueueItemDto[]> {
  const reqs = await findRequisitionsWaitingForDeliveryGate(db, REQUEST_LIST_LIMIT);
  return attachLinesToRequisitions(reqs);
}
