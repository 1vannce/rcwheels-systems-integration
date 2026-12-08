import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  roles,
  suppliers,
  users,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createRequisitionLine } from "@/test/stock-fixtures";

import type {
  PurchaseOrderDto,
  PurchaseRequisitionDto,
} from "../types/purchasing.dto";
import {
  canReadRequisitionThroughPurchaseService,
  canViewPurchaseOrdersService,
  getPurchaseOrderPrintService,
  getPurchaseRequisitionPrintService,
  listPurchaseChainRowsService,
  listPurchaseOrderChainRowsService,
  listPurchasingFormRowsService,
  toPurchaseOrderFormRow,
  toPurchaseRequisitionFormRow,
} from "./purchasing.form-rows.service";

it("maps a purchase request to a register row", () => {
  const request: PurchaseRequisitionDto = {
    purchaseRequisitionId: 12,
    requestedBy: 3,
    requestedByName: "Test Custodian",
    requestedAt: new Date("2026-12-01T02:00:00Z"),
    requestReason: "shortage",
    status: "open",
    reopenedAt: null,
    canCancel: true,
    cancelBlockedReason: null,
    lines: [
      {
        purchaseRequisitionLineId: 20,
        purchaseRequisitionId: 12,
        requisitionLineId: 5,
        requisitionId: 42,
        itemId: 1,
        itemCode: "ITEM-1",
        itemName: "Test item",
        unit: "pc",
        requestedQty: "4.000",
        committedQty: "0.000",
        remainingQty: "4.000",
      },
    ],
  };

  const row = toPurchaseRequisitionFormRow(request);

  expect(row.key).toBe("purchase_requisition:12");
  expect(row.reference).toBe("PR-0012");
  expect(row.anchorRequisitionId).toBe(42);
  expect(row.sourceReference).toBe("RF #42");
  expect(row.waitingForRoles).toEqual(["purchasing_staff"]);
});

it("maps a purchase order to a register row and totals its lines", () => {
  const order: PurchaseOrderDto & { preparedAt: Date } = {
    purchaseOrderId: 7,
    supplierId: 2,
    supplierName: "Test Supplier",
    preparedBy: 6,
    preparedByName: "Test Purchasing",
    approvedBy: null,
    approvedByName: null,
    orderedAt: null,
    approvedAt: null,
    status: "pending_approval",
    currentVersion: 1,
    deliveryTerms: null,
    deliveryFee: "0.00",
    supplierConfirmedAt: null,
    cancelledBy: null,
    cancelledByName: null,
    cancelledAt: null,
    cancellationReason: null,
    preparedAt: new Date("2026-12-02T02:00:00Z"),
    lines: [
      {
        purchaseOrderLineId: 9,
        purchaseOrderId: 7,
        purchaseRequisitionId: 12,
        purchaseRequisitionLineId: 20,
        requisitionLineId: 5,
        itemId: 1,
        itemCode: "ITEM-1",
        itemName: "Test item",
        unit: "pc",
        orderedQty: "3.000",
        unitPrice: "10.00",
        cancelledQty: "0.000",
        acceptedQty: "0.000",
        outstandingQty: "3.000",
      },
    ],
  };

  const row = toPurchaseOrderFormRow(order, 42);

  expect(row.reference).toBe("PO-0007");
  expect(row.valueCents).toBe(3000);
  expect(row.waitingForRoles).toEqual(["accounting_associate"]);
  expect(row.anchorPurchaseOrderId).toBe(7);
});

describeWithDatabase("purchasing form rows", () => {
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
      .insert(users)
      .values({
        authUserId: crypto.randomUUID(),
        email: "other-requester@rcwheels.test",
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

  async function purchaseChain() {
    const itemId = await createItem("PO-ROW", "10");
    const request = await createRequisitionLine(people.requester.userId, itemId, "5");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Form Supplier" })
      .returning();
    const [requestHeader] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
      })
      .returning();
    const [requestLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: requestHeader.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId,
        requestedQty: "5",
      })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
      })
      .returning();
    const [orderLine] = await db
      .insert(purchaseOrderLines)
      .values({
        purchaseOrderId: order.purchaseOrderId,
        purchaseRequisitionLineId: requestLine.purchaseRequisitionLineId,
        orderedQty: "5",
        unitPrice: "10.00",
      })
      .returning();
    await db.insert(purchaseOrderRevisions).values({
      purchaseOrderId: order.purchaseOrderId,
      versionNo: 1,
      changedBy: people.purchasing_staff.userId,
      snapshot: "{}",
    });

    return {
      requisitionId: request.requisitionId,
      requestId: requestHeader.purchaseRequisitionId,
      orderId: order.purchaseOrderId,
      orderLineId: orderLine.purchaseOrderLineId,
    };
  }

  it("shows the procurement chain to the requester and hides it from another requester", async () => {
    const chain = await purchaseChain();
    const other = await secondRequester();

    const requesterRows = await listPurchasingFormRowsService(people.requester);
    expect(requesterRows.map((row) => row.formType).sort()).toEqual([
      "purchase_order",
      "purchase_requisition",
    ]);

    expect(await listPurchasingFormRowsService(other)).toEqual([]);

    const purchasingRows = await listPurchasingFormRowsService(people.purchasing_staff);
    expect(purchasingRows).toHaveLength(2);

    const visibleOrders = await canViewPurchaseOrdersService(people.requester, [
      chain.orderId,
    ]);
    expect(visibleOrders.has(chain.orderId)).toBe(true);

    const hiddenOrders = await canViewPurchaseOrdersService(other, [chain.orderId]);
    expect(hiddenOrders.size).toBe(0);
  });

  it("lets Purchasing vouch for a linked request and returns both chains", async () => {
    const chain = await purchaseChain();

    expect(
      await canReadRequisitionThroughPurchaseService(
        people.purchasing_staff,
        chain.requisitionId,
      ),
    ).toBe(true);
    expect(
      await canReadRequisitionThroughPurchaseService(
        people.requester,
        chain.requisitionId,
      ),
    ).toBe(false);

    const requestChain = await listPurchaseChainRowsService(
      people.requester,
      chain.requisitionId,
    );
    expect(requestChain.map((row) => row.formType).sort()).toEqual([
      "purchase_order",
      "purchase_requisition",
    ]);

    const orderChain = await listPurchaseOrderChainRowsService(
      people.purchasing_staff,
      chain.orderId,
    );
    expect(orderChain.map((row) => row.formType).sort()).toEqual([
      "purchase_order",
      "purchase_requisition",
    ]);
  });

  it("serves print data only to linked readers", async () => {
    const chain = await purchaseChain();
    const other = await secondRequester();

    expect(
      await getPurchaseRequisitionPrintService(people.requester, chain.requestId),
    ).not.toBeNull();
    expect(
      await getPurchaseRequisitionPrintService(other, chain.requestId),
    ).toBeNull();

    const order = await getPurchaseOrderPrintService(
      people.requester,
      chain.orderId,
    );
    expect(order?.totalCents).toBe(5000);
    expect(
      await getPurchaseOrderPrintService(other, chain.orderId),
    ).toBeNull();
    expect(
      await getPurchaseOrderPrintService(people.purchasing_staff, chain.orderId),
    ).not.toBeNull();
  });
});
