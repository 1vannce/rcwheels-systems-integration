import "server-only";

import { db } from "@/db";
import {
  BlockedActionError,
  notifyRoles,
  recordAudit,
  runBusinessEvent,
  type AppUser,
} from "@/modules/core";
import { compareQuantities, formatQuantity, lockReorderState } from "@/modules/inventory";

import {
  findOpenReorderPurchaseRequisitionForItem,
  findOpenReorderPurchaseRequisitions,
  insertPurchaseRequisition,
  insertPurchaseRequisitionLines,
} from "../repositories/purchase-requisition.repository";
import type { CreateReorderPurchaseRequisitionDto } from "../schemas/purchase-requisition.dto";
import { formatPrNumber } from "../utils/pr-number.util";

const ZERO = "0.000";

function blocked(message: string, details: Record<string, unknown>): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "purchase_requisitions",
    entityId: 0,
    action: "purchase_requisition.create",
    details,
  });
}

/**
 * Open reorder PRs by item ID, so the low-stock review offers a reorder PR
 * only for items without one. The create service checks again on the server.
 */
export async function listOpenReorderPurchaseRequisitionsByItemService(): Promise<
  Map<number, number>
> {
  const rows = await findOpenReorderPurchaseRequisitions(db);
  const byItem = new Map<number, number>();

  for (const row of rows) {
    if (!byItem.has(row.itemId)) {
      byItem.set(row.itemId, row.purchaseRequisitionId);
    }
  }

  return byItem;
}

/**
 * Raises a reorder purchase requisition for one item at or below its reorder
 * point (BR-IN-44, BR-PU-02). The Custodian enters the quantity after checking
 * the open coverage; the PR has no requisition line, changes no stock, and does
 * not approve spending. Only one open reorder PR per item is allowed; open
 * shortage PRs and POs are coverage, not duplicates.
 */
export async function createReorderPurchaseRequisitionService(
  actor: AppUser,
  dto: CreateReorderPurchaseRequisitionDto,
): Promise<{ purchaseRequisitionId: number }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "inventory_custodian") {
      throw blocked("Only the Inventory Custodian can raise a purchase requisition.", {
        itemId: dto.itemId,
      });
    }

    // Locks the item so a second Custodian waits here and then sees this PR.
    const state = await lockReorderState(tx, dto.itemId);

    if (!state) {
      throw blocked("The item no longer exists.", { itemId: dto.itemId });
    }

    if (compareQuantities(state.reorderPoint, ZERO) <= 0) {
      throw blocked("No reorder point is set for this item.", {
        itemId: dto.itemId,
        reorderPoint: state.reorderPoint,
      });
    }

    if (compareQuantities(state.available, state.reorderPoint) > 0) {
      throw blocked("This item is no longer at or below its reorder point.", {
        itemId: dto.itemId,
        available: state.available,
        reorderPoint: state.reorderPoint,
      });
    }

    const openReorderId = await findOpenReorderPurchaseRequisitionForItem(tx, dto.itemId);

    if (openReorderId !== null) {
      throw blocked(
        `Reorder purchase requisition ${formatPrNumber(openReorderId)} is already open for ${state.itemCode}.`,
        { itemId: dto.itemId, purchaseRequisitionId: openReorderId },
      );
    }

    const purchaseRequisitionId = await insertPurchaseRequisition(tx, {
      requestedBy: actor.userId,
      requestReason: "reorder",
    });

    await insertPurchaseRequisitionLines(tx, purchaseRequisitionId, [
      { requisitionLineId: null, itemId: dto.itemId, requestedQty: dto.requestedQty },
    ]);

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "purchase_requisitions",
      entityId: purchaseRequisitionId,
      action: "purchase_requisition.create",
      details: {
        itemId: dto.itemId,
        requestReason: "reorder",
        requestedQty: dto.requestedQty,
        available: state.available,
        reorderPoint: state.reorderPoint,
        coverageQty: state.coverage.totalQty,
        purchaseOrderIds: state.coverage.purchaseOrders.map((po) => po.purchaseOrderId),
        purchaseRequisitionIds: state.coverage.purchaseRequisitions.map(
          (pr) => pr.purchaseRequisitionId,
        ),
      },
    });

    await notifyRoles(
      tx,
      ["purchasing_staff"],
      {
        type: "purchase_requisition_created",
        message: `Reorder purchase requisition ${formatPrNumber(purchaseRequisitionId)} was raised for ${state.itemCode} (${formatQuantity(dto.requestedQty)} ${state.unit}).`,
      },
      actor.userId,
    );

    return { purchaseRequisitionId };
  });
}
