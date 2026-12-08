import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import { items } from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem } from "@/test/stock-fixtures";

import type { SalesDeduction, StockAdjustment } from "../types/stock.type";
import { requestAdjustment } from "./adjustment.service";
import {
  listInventoryExceptionRowsService,
  listInventoryFormRowsService,
  toSalesDeductionFormRow,
  toStockAdjustmentFormRow,
} from "./inventory.form-rows.service";
import { recordSalesDeduction, todayInManila } from "./sales-deduction.service";

it("maps a stock adjustment to a register row", () => {
  const adjustment: StockAdjustment = {
    adjustmentId: 3,
    itemId: 1,
    itemCode: "ADJ-ITEM",
    itemName: "Test item",
    unit: "pc",
    condition: "usable",
    recordedQty: "10.000",
    countedQty: "9.000",
    reason: "Damaged",
    status: "pending",
    countedAt: new Date("2026-12-03T02:00:00Z"),
    countedById: 4,
    countedByName: "Test Custodian",
    approvedByName: null,
  };

  const row = toStockAdjustmentFormRow(adjustment);

  expect(row.key).toBe("stock_adjustment:3");
  expect(row.reference).toBe("ADJ-0003");
  expect(row.statusLabel).toBe("Waiting for approval");
  expect(row.waitingForRoles).toEqual(["inventory_manager"]);
  expect(row.anchorRequisitionId).toBeNull();
});

it("maps a sales deduction to a register row", () => {
  const deduction: SalesDeduction = {
    movementId: 8,
    itemId: 1,
    itemCode: "SALE-ITEM",
    itemName: "Test item",
    unit: "pc",
    quantity: "2.000",
    eventKey: "sales:SI-1001:1",
    postedAt: new Date("2026-12-04T02:00:00Z"),
    reversedByMovementId: null,
  };

  const row = toSalesDeductionFormRow(deduction);

  expect(row.key).toBe("sales_deduction:8");
  expect(row.reference).toBe("SD-0008");
  expect(row.sourceReference).toBe("SI-1001");
  expect(row.statusLabel).toBe("Posted");
});

describeWithDatabase("inventory form rows", () => {
  let users: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    users = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function seededItem() {
    const itemId = await createItem("INV-ROW", "20");
    await db.update(items).set({ reorderPoint: "25" }).where(eq(items.itemId, itemId));

    return itemId;
  }

  it("shows adjustments to both inventory roles and sales to the Custodian only", async () => {
    const itemId = await seededItem();

    await requestAdjustment(users.inventory_custodian, {
      itemId,
      condition: "usable",
      countedQty: "20",
      reason: "Initial count",
    });
    await recordSalesDeduction(users.inventory_custodian, {
      itemId,
      quantity: "2",
      salesRef: "SI-ROW-1",
      saleDate: todayInManila(),
    });

    const custodianRows = await listInventoryFormRowsService(users.inventory_custodian);
    expect(custodianRows.filter((row) => row.formType === "stock_adjustment")).toHaveLength(1);
    expect(custodianRows.filter((row) => row.formType === "sales_deduction")).toHaveLength(1);

    const managerRows = await listInventoryFormRowsService(users.inventory_manager);
    expect(managerRows.filter((row) => row.formType === "stock_adjustment")).toHaveLength(1);
    expect(managerRows.filter((row) => row.formType === "sales_deduction")).toHaveLength(0);

    expect(await listInventoryFormRowsService(users.requester)).toEqual([]);
  });

  it("raises low stock, incomplete balance, and pending count exceptions", async () => {
    const itemId = await seededItem();

    await requestAdjustment(users.inventory_custodian, {
      itemId,
      condition: "usable",
      countedQty: "20",
      reason: "Initial count",
    });
    await recordSalesDeduction(users.inventory_custodian, {
      itemId,
      quantity: "1",
      salesRef: "SI-ROW-2",
      saleDate: "2020-01-01",
    });

    const rows = await listInventoryExceptionRowsService(users.inventory_manager);
    const categories = new Set(rows.map((row) => row.category));

    expect(categories.has("low_stock")).toBe(true);
    expect(categories.has("incomplete_stock_balance")).toBe(true);
    expect(categories.has("pending_stock_adjustment")).toBe(true);

    expect(await listInventoryExceptionRowsService(users.requester)).toEqual([]);
  });
});
