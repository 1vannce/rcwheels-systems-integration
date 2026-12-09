import "server-only";

import { db } from "@/db";
import { AppUser, notifyRoles, recordAudit, runBusinessEvent } from "@/modules/core";
import { compareQuantities, formatQuantity } from "@/modules/inventory";

import {
  findOpenDispatchByRequisition,
  findRequisitionLines,
  findRequisitionsReadyForAr,
  insertAcknowledgementReceipt,
  insertDispatch,
  insertDispatchLines,
  lockRequisition,
} from "../repositories/requisition.repository";
import { PrepareAcknowledgementReceiptDto } from "../schemas/requisition.dto";
import {
  AR_PREPARABLE_STATUSES,
  RequisitionQueueItemDto,
} from "../types/requisition.dto";
import { attachLinesToRequisitions } from "./requisition.lists.service";
import { actionBlockedUtil as blocked } from "./utils/requisition.action-blocker.util";

/** Defines How many rows a request list returns before it needs paging. */
const REQUEST_LIST_LIMIT = 100;

/** Notification type fired when the Custodian prepares an AR awaiting the Manager gate. */
const AR_PREPARED_NOTIFICATION = "requisition.ar_prepared";

/**
 * Prepares the dispatch and acknowledgement receipt for a reserved request.
 *
 * One transaction writes the dispatch (`status = "prepared"`) and its lines,
 * the prepared AR, the audit entry, and alerts the Inventory Control Manager
 * to review and set the request For Delivery (BR-RQ-10, PLAN decision 5).
 * Stock is not deducted here; the dispatch posts it once when released (BR-IN-04).
 */
export async function prepareAcknowledgementReceiptService(
  actor: AppUser,
  dto: PrepareAcknowledgementReceiptDto,
): Promise<{ dispatchId: number; acknowledgementReceiptId: number }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    const locked = await lockRequisition(tx, dto.requisitionId);

    if (!locked) {
      throw blocked("The request no longer exists.", "requisition.prepare-ar", dto);
    }

    if (!(AR_PREPARABLE_STATUSES as readonly string[]).includes(locked.status)) {
      throw blocked(
        "Only a reserved request can be prepared for delivery.",
        "requisition.prepare-ar",
        { requisitionId: dto.requisitionId, status: locked.status },
      );
    }

    // One open AR at a time: any prepared or For Delivery dispatch must be
    // released before the remainder of a partial issue can be prepared (issue #31).
    if (await findOpenDispatchByRequisition(tx, dto.requisitionId)) {
      throw blocked(
        "An acknowledgement receipt is already open on this request.",
        "requisition.prepare-ar",
        dto,
      );
    }

    const lines = await findRequisitionLines(tx, dto.requisitionId);
    const lineById = new Map(lines.map((line) => [line.requisitionLineId, line]));

    if (new Set(dto.lines.map((line) => line.requisitionLineId)).size !== dto.lines.length) {
      throw blocked("A line can appear only once on a receipt.", "requisition.prepare-ar", dto);
    }

    const dispatchLines = dto.lines.map((line) => {
      const existing = lineById.get(line.requisitionLineId);

      if (!existing) {
        throw blocked("A line does not belong to this request.", "requisition.prepare-ar", dto);
      }

      if (compareQuantities(line.sentQty, existing.reservedQty) > 0) {
        throw blocked(
          `Only ${formatQuantity(existing.reservedQty)} is reserved for this line.`,
          "requisition.prepare-ar",
          dto,
        );
      }

      if (compareQuantities(line.sentQty, existing.unissuedQty) > 0) {
        throw blocked(
          `Only ${formatQuantity(existing.unissuedQty)} still needs to be sent.`,
          "requisition.prepare-ar",
          dto,
        );
      }

      return { requisitionLineId: line.requisitionLineId, sentQty: line.sentQty };
    });

    const dispatchId = await insertDispatch(tx, {
      requisitionId: dto.requisitionId,
      dispatchedBy: actor.userId,
      deliveryPersonnel: dto.deliveryPersonnel,
      status: "prepared",
    });

    await insertDispatchLines(tx, dispatchId, dispatchLines);
    const acknowledgementReceiptId = await insertAcknowledgementReceipt(tx, {
      dispatchId,
      preparedBy: actor.userId,
    });

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "requisitions",
      entityId: dto.requisitionId,
      action: "requisition.prepare-ar",
      details: {
        dispatchId,
        acknowledgementReceiptId,
        deliveryPersonnel: dto.deliveryPersonnel,
        lines: dto.lines,
      },
    });

    await notifyRoles(
      tx,
      ["inventory_manager"],
      {
        type: AR_PREPARED_NOTIFICATION,
        message: `Acknowledgement receipt for RF #${dto.requisitionId} was prepared and awaits your approval to set For Delivery.`,
        requisitionId: dto.requisitionId,
      },
      actor.userId,
    );

    return { dispatchId, acknowledgementReceiptId };
  });
}

/** Requests with reserved stock and no open AR: the AR preparation queue. */
export async function listReadyForArPreparationService(): Promise<RequisitionQueueItemDto[]> {
  const reqs = await findRequisitionsReadyForAr(db, REQUEST_LIST_LIMIT);
  return attachLinesToRequisitions(reqs);
}
