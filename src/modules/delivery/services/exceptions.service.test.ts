import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  items,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  roles,
  supplierDiscrepancies,
  suppliers,
  users as usersTable,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import {
  createDispatchLine,
  createItem,
  createRequisitionLine,
  createReturnLine,
} from "@/test/stock-fixtures";

import { listExceptionRowsService } from "./exceptions.service";

describeWithDatabase("exceptions composer", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function secondRequester(): Promise<AppUser> {
    const [requesterRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.roleName, "requester"));
    const [user] = await db
      .insert(usersTable)
      .values({
        authUserId: crypto.randomUUID(),
        email: "exceptions-other@rcwheels.test",
        fullName: "Other Requester",
        roleId: requesterRole.roleId,
      })
      .returning();

    return {
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role: "requester",
      approverId: user.approverId,
    };
  }

  async function seededExceptions() {
    const itemId = await createItem("EXC-LOW", "1");
    await db.update(items).set({ reorderPoint: "10" }).where(eq(items.itemId, itemId));

    const request = await createRequisitionLine(people.requester.userId, itemId, "2");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Exception Supplier" })
      .returning();
    const [purchaseRequest] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
      })
      .returning();
    const [purchaseRequestLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: purchaseRequest.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId,
        requestedQty: "2",
      })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
        status: "pending_approval",
      })
      .returning();
    const [orderLine] = await db
      .insert(purchaseOrderLines)
      .values({
        purchaseOrderId: order.purchaseOrderId,
        purchaseRequisitionLineId: purchaseRequestLine.purchaseRequisitionLineId,
        orderedQty: "2",
        unitPrice: "10.00",
      })
      .returning();
    await db.insert(supplierDiscrepancies).values({
      purchaseOrderLineId: orderLine.purchaseOrderLineId,
      reportedBy: people.inventory_custodian.userId,
      problem: "Damaged",
      affectedQty: "1",
    });

    const dispatchLineId = await createDispatchLine(
      people.inventory_custodian.userId,
      request,
      "1",
    );
    await createReturnLine(people.requester.userId, dispatchLineId, "1");

    return { request, order };
  }

  function categories(rows: Awaited<ReturnType<typeof listExceptionRowsService>>) {
    return new Set(rows.map((row) => row.category));
  }

  it("matches each category to the role matrix", async () => {
    await seededExceptions();

    const custodian = categories(
      await listExceptionRowsService(people.inventory_custodian),
    );
    expect(custodian.has("low_stock")).toBe(true);
    expect(custodian.has("open_supplier_discrepancy")).toBe(true);
    expect(custodian.has("requester_discrepancy_pending")).toBe(true);
    expect(custodian.has("return_awaiting_inspection")).toBe(true);
    expect(custodian.has("purchase_requisition_uncovered_demand")).toBe(true);
    expect(custodian.has("purchase_order_pending_accounting")).toBe(false);

    const purchasing = categories(
      await listExceptionRowsService(people.purchasing_staff),
    );
    expect(purchasing.has("open_supplier_discrepancy")).toBe(true);
    expect(purchasing.has("purchase_requisition_uncovered_demand")).toBe(true);
    expect(purchasing.has("low_stock")).toBe(false);
    expect(purchasing.has("requester_discrepancy_pending")).toBe(false);

    const accounting = categories(
      await listExceptionRowsService(people.accounting_associate),
    );
    expect(accounting.has("purchase_order_pending_accounting")).toBe(true);
    // An open, non-cancellation SDR is not Accounting's exception.
    expect(accounting.has("open_supplier_discrepancy")).toBe(false);
    expect(accounting.has("purchase_requisition_uncovered_demand")).toBe(false);

    const requester = categories(await listExceptionRowsService(people.requester));
    expect(requester.has("requester_discrepancy_pending")).toBe(true);
    expect(requester.has("return_awaiting_inspection")).toBe(true);
    expect(requester.has("low_stock")).toBe(false);
    expect(requester.has("purchase_order_pending_accounting")).toBe(false);

    const admin = categories(
      await listExceptionRowsService(people.system_administrator),
    );
    expect(admin.has("low_stock")).toBe(true);
    expect(admin.has("open_supplier_discrepancy")).toBe(true);
    expect(admin.has("requester_discrepancy_pending")).toBe(true);
    expect(admin.has("return_awaiting_inspection")).toBe(true);
    expect(admin.has("purchase_order_pending_accounting")).toBe(true);
    expect(admin.has("purchase_requisition_uncovered_demand")).toBe(true);
  });

  it("does not leak another requester's discrepancy or return", async () => {
    await seededExceptions();
    const other = await secondRequester();

    expect(await listExceptionRowsService(other)).toEqual([]);

    const own = await listExceptionRowsService(people.requester);
    expect(own.filter((row) => row.category === "requester_discrepancy_pending")).toHaveLength(
      1,
    );
    expect(own.filter((row) => row.category === "return_awaiting_inspection")).toHaveLength(
      1,
    );
  });
});
