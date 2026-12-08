import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  items,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  stockBalances,
  suppliers,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createRequisitionLine } from "@/test/stock-fixtures";

import { listLowStockItems } from "./low-stock.service";
import { getReorderCoverage } from "./reorder.service";
import { releaseReservation, reserveStock } from "./stock.service";

// The low-stock review (BR-IN-43, BR-IN-44): items at or below a set reorder
// point, with the open PR and PO coverage the Custodian checks first.
describeWithDatabase("low-stock list", () => {
  let users: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    users = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function itemWithReorderPoint(itemCode: string, onHandQty: string, reorderPoint: string) {
    const itemId = await createItem(itemCode, onHandQty);

    await db.update(items).set({ reorderPoint }).where(eq(items.itemId, itemId));

    return itemId;
  }

  async function openPurchaseRequisition(itemId: number, requestedQty: string) {
    const [pr] = await db
      .insert(purchaseRequisitions)
      .values({ requestedBy: users.inventory_custodian.userId, requestReason: "reorder" })
      .returning();
    const [line] = await db
      .insert(purchaseRequisitionLines)
      .values({ purchaseRequisitionId: pr.purchaseRequisitionId, itemId, requestedQty })
      .returning();

    return { purchaseRequisitionId: pr.purchaseRequisitionId, line };
  }

  /** A placed PO for `orderedQty` of the item, made from its own covered PR. */
  async function openPurchaseOrder(itemId: number, orderedQty: string) {
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Test Supplier" })
      .returning();
    const { purchaseRequisitionId, line } = await openPurchaseRequisition(itemId, orderedQty);

    await db
      .update(purchaseRequisitions)
      .set({ status: "covered" })
      .where(eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId));

    const [po] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: users.purchasing_staff.userId,
        status: "placed",
      })
      .returning();

    await db.insert(purchaseOrderLines).values({
      purchaseOrderId: po.purchaseOrderId,
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      orderedQty,
      unitPrice: "1500",
    });

    return po.purchaseOrderId;
  }

  it("lists items at or below a set reorder point and nothing else", async () => {
    const atPoint = await itemWithReorderPoint("TIRE-AT", "8", "8");
    const below = await itemWithReorderPoint("TIRE-BELOW", "3", "8");

    await itemWithReorderPoint("TIRE-ABOVE", "9", "8");
    await itemWithReorderPoint("TIRE-NOPOINT", "0", "0");

    const list = await listLowStockItems();

    expect(list.map((item) => item.itemId)).toEqual([atPoint, below]);
    expect(list[0]).toMatchObject({
      itemCode: "TIRE-AT",
      unit: "pc",
      usable: "8.000",
      reserved: "0.000",
      available: "8.000",
      reorderPoint: "8.000",
      isIncomplete: false,
    });
  });

  it("measures available as usable minus active reservations", async () => {
    const itemId = await itemWithReorderPoint("TIRE-RES", "10", "8");
    const line = await createRequisitionLine(users.requester.userId, itemId, "3");

    await db.transaction((tx) =>
      reserveStock(tx, { requisitionLineId: line.requisitionLineId, quantity: "3", sourceRef: "r1" }),
    );

    const [item] = await listLowStockItems();

    expect(item).toMatchObject({ itemId, usable: "10.000", reserved: "3.000", available: "7.000" });
  });

  it("shows open PO outstanding and open PR unordered quantity, the same as the reorder alert", async () => {
    const itemId = await itemWithReorderPoint("TIRE-COV", "2", "8");
    const purchaseOrderId = await openPurchaseOrder(itemId, "6");
    const { purchaseRequisitionId } = await openPurchaseRequisition(itemId, "4");

    const [item] = await listLowStockItems();

    expect(item.coverage).toEqual({
      purchaseOrders: [{ purchaseOrderId, status: "placed", outstandingQty: "6.000" }],
      purchaseRequisitions: [{ purchaseRequisitionId, unorderedQty: "4.000" }],
      totalQty: "10.000",
    });
    expect(item.coverage).toEqual(await getReorderCoverage(db, itemId));
  });

  it("drops an item once available rises above its point", async () => {
    const itemId = await itemWithReorderPoint("TIRE-UP", "10", "8");
    const line = await createRequisitionLine(users.requester.userId, itemId, "3");
    const { reservationId } = await db.transaction((tx) =>
      reserveStock(tx, { requisitionLineId: line.requisitionLineId, quantity: "3", sourceRef: "r1" }),
    );

    expect((await listLowStockItems()).map((item) => item.itemId)).toEqual([itemId]);

    await db.transaction((tx) => releaseReservation(tx, { reservationId }));

    expect(await listLowStockItems()).toEqual([]);
  });

  it("carries the incomplete-balance flag through", async () => {
    const itemId = await itemWithReorderPoint("TIRE-INC", "1", "8");

    await db
      .update(stockBalances)
      .set({ isIncomplete: true })
      .where(and(eq(stockBalances.itemId, itemId), eq(stockBalances.condition, "usable")));

    const [item] = await listLowStockItems();

    expect(item).toMatchObject({ itemId, isIncomplete: true });
  });
});
