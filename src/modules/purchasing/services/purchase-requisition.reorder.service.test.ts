import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  items,
  notifications,
  purchaseRequisitionLines,
  purchaseRequisitions,
  stockMovements,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import { listLowStockItems } from "@/modules/inventory";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createRequisitionLine } from "@/test/stock-fixtures";

import { CreateReorderPurchaseRequisitionDto } from "../schemas/purchase-requisition.dto";
import { cancelPurchaseRequisitionService } from "./purchase-requisition.cancel.service";
import {
  createReorderPurchaseRequisitionService,
  listOpenReorderPurchaseRequisitionsByItemService,
} from "./purchase-requisition.create-reorder.service";
import { listOpenPurchaseRequisitionsService } from "./purchase-requisition.lists.service";

describe("reorder purchase requisition DTO", () => {
  it("accepts a positive quantity with up to 3 decimals", () => {
    expect(
      CreateReorderPurchaseRequisitionDto.safeParse({ itemId: "4", requestedQty: "12.5" }).success,
    ).toBe(true);
  });

  it.each(["0", "0.000", "-1", "1.2345", "", "abc"])("rejects quantity %j", (requestedQty) => {
    expect(
      CreateReorderPurchaseRequisitionDto.safeParse({ itemId: "4", requestedQty }).success,
    ).toBe(false);
  });

  it("rejects a missing or non-positive item", () => {
    expect(
      CreateReorderPurchaseRequisitionDto.safeParse({ itemId: "0", requestedQty: "1" }).success,
    ).toBe(false);
    expect(CreateReorderPurchaseRequisitionDto.safeParse({ requestedQty: "1" }).success).toBe(
      false,
    );
  });
});

// Scenario 9 and SC-PU-10: the Custodian raises a reorder PR for a low item
// after checking coverage. It has no requisition line and only one may be open
// per item.
describeWithDatabase("reorder purchase requisition service", () => {
  let users: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    users = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function lowItem(itemCode = "TIRE-LOW", onHandQty = "2", reorderPoint = "8") {
    const itemId = await createItem(itemCode, onHandQty);

    await db.update(items).set({ reorderPoint }).where(eq(items.itemId, itemId));

    return itemId;
  }

  function raise(itemId: number, requestedQty = "10", actor = users.inventory_custodian) {
    return createReorderPurchaseRequisitionService(actor, { itemId, requestedQty });
  }

  it("creates an open reorder PR with one line and no requisition line", async () => {
    const itemId = await lowItem();

    const { purchaseRequisitionId } = await raise(itemId, "10");

    const [header] = await db
      .select()
      .from(purchaseRequisitions)
      .where(eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId));
    const lines = await db
      .select()
      .from(purchaseRequisitionLines)
      .where(eq(purchaseRequisitionLines.purchaseRequisitionId, purchaseRequisitionId));

    expect(header).toMatchObject({
      requestReason: "reorder",
      status: "open",
      requestedBy: users.inventory_custodian.userId,
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ itemId, requisitionLineId: null, requestedQty: "10.000" });
    expect(await db.select().from(stockMovements)).toEqual([]);
  });

  it("records the audit row and notifies Purchasing Staff only", async () => {
    const itemId = await lowItem();

    const { purchaseRequisitionId } = await raise(itemId, "10");

    const [audit] = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "purchase_requisition.create"),
          eq(auditLog.entityId, purchaseRequisitionId),
        ),
      );

    expect(audit).toMatchObject({
      actorUserId: users.inventory_custodian.userId,
      entityType: "purchase_requisitions",
    });
    expect(JSON.parse(audit.changeDetails ?? "{}")).toMatchObject({
      itemId,
      requestReason: "reorder",
      requestedQty: "10",
      available: "2.000",
      reorderPoint: "8.000",
      coverageQty: "0.000",
    });

    const sent = await db
      .select()
      .from(notifications)
      .where(eq(notifications.notificationType, "purchase_requisition_created"));

    expect(sent.map((row) => row.recipientUserId)).toEqual([users.purchasing_staff.userId]);
    expect(sent[0].message).toContain("PR-0001");
    expect(sent[0].message).toContain("TIRE-LOW");
    expect(sent[0].message).toContain("10 pc");
  });

  it("blocks a second open reorder PR for the same item", async () => {
    const itemId = await lowItem();

    await raise(itemId, "10");

    await expect(raise(itemId, "5")).rejects.toThrow(
      "Reorder purchase requisition PR-0001 is already open for TIRE-LOW.",
    );
    expect(await db.select().from(purchaseRequisitions)).toHaveLength(1);
  });

  it("allows a new reorder PR once the open one is cancelled", async () => {
    const itemId = await lowItem();
    const first = await raise(itemId, "10");

    await cancelPurchaseRequisitionService(users.purchasing_staff, {
      purchaseRequisitionId: first.purchaseRequisitionId,
      reason: "Supplier discontinued this size",
    });

    const second = await raise(itemId, "6");

    expect(second.purchaseRequisitionId).not.toBe(first.purchaseRequisitionId);
  });

  it("lets only one of two Custodians raising at the same time succeed, even with no usable balance row", async () => {
    const [item] = await db
      .insert(items)
      .values({
        itemCode: "TIRE-NOBAL",
        itemName: "Test TIRE-NOBAL",
        specification: "Test",
        unit: "pc",
        reorderPoint: "4",
      })
      .returning();

    const results = await Promise.allSettled([raise(item.itemId, "4"), raise(item.itemId, "4")]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await db.select().from(purchaseRequisitions)).toHaveLength(1);
  });

  it("does not treat an open shortage PR as a duplicate", async () => {
    const itemId = await lowItem();
    const line = await createRequisitionLine(users.requester.userId, itemId, "3");
    const [shortage] = await db
      .insert(purchaseRequisitions)
      .values({ requestedBy: users.inventory_custodian.userId, requestReason: "shortage" })
      .returning();

    await db.insert(purchaseRequisitionLines).values({
      purchaseRequisitionId: shortage.purchaseRequisitionId,
      requisitionLineId: line.requisitionLineId,
      itemId,
      requestedQty: "3",
    });

    const { purchaseRequisitionId } = await raise(itemId, "10");

    expect(purchaseRequisitionId).not.toBe(shortage.purchaseRequisitionId);

    const [audit] = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "purchase_requisition.create"),
          eq(auditLog.entityId, purchaseRequisitionId),
        ),
      );

    expect(JSON.parse(audit.changeDetails ?? "{}")).toMatchObject({
      coverageQty: "3.000",
      purchaseRequisitionIds: [shortage.purchaseRequisitionId],
    });
  });

  it("blocks an item with no reorder point", async () => {
    const itemId = await lowItem("TIRE-NOPOINT", "0", "0");

    await expect(raise(itemId)).rejects.toThrow("No reorder point is set for this item.");
  });

  it("blocks an item that has risen above its reorder point", async () => {
    const itemId = await lowItem("TIRE-UP", "9", "8");

    await expect(raise(itemId)).rejects.toThrow(
      "This item is no longer at or below its reorder point.",
    );
  });

  it("blocks an item that does not exist", async () => {
    await expect(raise(9999)).rejects.toThrow("The item no longer exists.");
  });

  it("blocks roles other than the Inventory Custodian", async () => {
    const itemId = await lowItem();

    await expect(raise(itemId, "10", users.inventory_manager)).rejects.toThrow(
      "Only the Inventory Custodian can raise a purchase requisition.",
    );
    expect(await db.select().from(purchaseRequisitions)).toEqual([]);
  });

  it("counts the new PR as coverage so a later review does not double-count it", async () => {
    const itemId = await lowItem();
    const { purchaseRequisitionId } = await raise(itemId, "10");

    const [item] = await listLowStockItems();

    expect(item.coverage.purchaseRequisitions).toEqual([
      { purchaseRequisitionId, unorderedQty: "10.000" },
    ]);
    expect(item.coverage.totalQty).toBe("10.000");
  });

  it("shows in the Purchasing queue as a reorder PR with no source request", async () => {
    const itemId = await lowItem();
    const { purchaseRequisitionId } = await raise(itemId, "10");

    const [queued] = await listOpenPurchaseRequisitionsService();

    expect(queued).toMatchObject({ purchaseRequisitionId, requestReason: "reorder" });
    expect(queued.lines).toHaveLength(1);
    expect(queued.lines[0]).toMatchObject({ requisitionLineId: null, requisitionId: null });
    expect(await listOpenReorderPurchaseRequisitionsByItemService()).toEqual(
      new Map([[itemId, purchaseRequisitionId]]),
    );
  });
});
