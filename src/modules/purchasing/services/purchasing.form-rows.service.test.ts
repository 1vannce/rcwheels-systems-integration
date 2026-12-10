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
  supplierQuotes,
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
  PurchaseOrderStatus,
  PurchaseRequisitionDto,
} from "../types/purchasing.dto";
import {
  canReadRequisitionThroughPurchaseService,
  canViewPurchaseOrdersService,
  getPurchaseOrderPrintService,
  getPurchaseRequisitionPrintService,
  listPurchaseChainRowsService,
  listPurchaseOrderChainRowsService,
  listPurchaseOrderSourcesService,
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

  const row = toPurchaseRequisitionFormRow(request, {
    source: { reference: "RF-2026-12-0042", href: "/requisitions/42/print" },
    canOpenPage: true,
  });

  expect(row.key).toBe("purchase_requisition:12");
  expect(row.reference).toBe("PR-0012");
  expect(row.anchorRequisitionId).toBe(42);
  expect(row.sourceReference).toBe("RF-2026-12-0042");
  expect(row.sourceHref).toBe("/requisitions/42/print");
  expect(row.href).toBe("/purchasing/requisitions/12");
  expect(row.waitingForRoles).toEqual(["purchasing_staff"]);

  // Without the PR screen the row opens the read-only print sheet instead.
  const linked = toPurchaseRequisitionFormRow(request, { source: null, canOpenPage: false });
  expect(linked.href).toBe("/purchasing/requisitions/12/print");
  expect(linked.sourceReference).toBeNull();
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
    deliveryFee: "150.00",
    discount: "25.00",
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

  const row = toPurchaseOrderFormRow(order, 42, {
    source: { reference: "RF-2026-12-0042", href: "/requisitions/42" },
    canOpenPage: false,
  });

  expect(row.reference).toBe("PO-0007");
  // Lines (3 × 10.00) plus the delivery fee, minus the discount.
  expect(row.valueCents).toBe(15500);
  expect(row.href).toBe("/purchasing/orders/7/print");
  expect(row.sourceReference).toBe("RF-2026-12-0042");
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

  async function reorderChain(status: PurchaseOrderStatus) {
    const itemId = await createItem(`REORDER-${status}`, "10");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: `Reorder Supplier ${status}` })
      .returning();
    const [requestHeader] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "reorder",
      })
      .returning();
    const [requestLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: requestHeader.purchaseRequisitionId,
        itemId,
        requestedQty: "5",
      })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
        status,
      })
      .returning();
    await db.insert(purchaseOrderLines).values({
      purchaseOrderId: order.purchaseOrderId,
      purchaseRequisitionLineId: requestLine.purchaseRequisitionLineId,
      orderedQty: "5",
      unitPrice: "10.00",
    });

    return { requestId: requestHeader.purchaseRequisitionId, orderId: order.purchaseOrderId };
  }

  async function purchaseChain() {
    const itemId = await createItem("PO-ROW", "10");
    const request = await createRequisitionLine(people.requester.userId, itemId, "5");
    const [supplier] = await db
      .insert(suppliers)
      .values({
        supplierName: "Form Supplier",
        contactPerson: "Form Contact",
        contactDetails: "form@supplier.test",
        address: "Mandaue City, Cebu",
      })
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
    const [quote] = await db
      .insert(supplierQuotes)
      .values({
        purchaseRequisitionId: requestHeader.purchaseRequisitionId,
        supplierId: supplier.supplierId,
        versionNo: 1,
        deliveryTerms: "Quote delivery terms",
        expectedDeliveryDate: new Date("2026-12-20"),
        recordedBy: people.purchasing_staff.userId,
      })
      .returning();
    await db.insert(purchaseOrderRevisions).values({
      purchaseOrderId: order.purchaseOrderId,
      versionNo: 1,
      changedBy: people.purchasing_staff.userId,
      sourceQuoteId: quote.quoteId,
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

  it("caps PR rows after the access filter", async () => {
    const chain = await purchaseChain();
    // 100 newer PRs with no request line, which a requester may not read.
    await db.insert(purchaseRequisitions).values(
      Array.from({ length: 100 }, () => ({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "reorder" as const,
      })),
    );

    const requesterRows = await listPurchasingFormRowsService(people.requester);
    expect(
      requesterRows
        .filter((row) => row.formType === "purchase_requisition")
        .map((row) => row.key),
    ).toEqual([`purchase_requisition:${chain.requestId}`]);
  });

  it("builds row links for each viewer", async () => {
    const chain = await purchaseChain();

    const [requesterRequest] = (await listPurchasingFormRowsService(people.requester)).filter(
      (row) => row.formType === "purchase_requisition",
    );
    expect(requesterRequest.sourceReference).toMatch(/^RF-/);
    expect(requesterRequest.sourceHref).toBe(`/requisitions/${chain.requisitionId}`);
    expect(requesterRequest.href).toBe(`/purchasing/requisitions/${chain.requestId}/print`);

    const purchasingRows = await listPurchasingFormRowsService(people.purchasing_staff);
    const purchasingRequest = purchasingRows.find(
      (row) => row.formType === "purchase_requisition",
    );
    const purchasingOrder = purchasingRows.find((row) => row.formType === "purchase_order");
    expect(purchasingRequest?.sourceHref).toBe(`/requisitions/${chain.requisitionId}/print`);
    expect(purchasingRequest?.href).toBe(`/purchasing/requisitions/${chain.requestId}`);
    expect(purchasingOrder?.href).toBe(`/purchasing/orders/${chain.orderId}`);

    // Accounting has no PO editor, so the order opens its print sheet.
    const accountingOrder = (
      await listPurchasingFormRowsService(people.accounting_associate)
    ).find((row) => row.formType === "purchase_order");
    expect(accountingOrder?.href).toBe(`/purchasing/orders/${chain.orderId}/print`);

    const sources = await listPurchaseOrderSourcesService(people.requester, [chain.orderId]);
    expect(sources.get(chain.orderId)?.href).toBe(`/purchasing/orders/${chain.orderId}/print`);
  });

  it("lets Delivery Operations read the POs it receives and their PRs", async () => {
    const placed = await reorderChain("placed");
    const pending = await reorderChain("pending_approval");

    const rows = await listPurchasingFormRowsService(people.delivery_operations);
    expect(rows.map((row) => row.key).sort()).toEqual(
      [
        `purchase_order:${placed.orderId}`,
        `purchase_requisition:${placed.requestId}`,
      ].sort(),
    );

    const visible = await canViewPurchaseOrdersService(people.delivery_operations, [
      placed.orderId,
      pending.orderId,
    ]);
    expect([...visible]).toEqual([placed.orderId]);

    expect(
      await getPurchaseOrderPrintService(people.delivery_operations, placed.orderId),
    ).not.toBeNull();
    expect(
      await getPurchaseRequisitionPrintService(people.delivery_operations, placed.requestId),
    ).not.toBeNull();
    expect(
      await getPurchaseRequisitionPrintService(people.delivery_operations, pending.requestId),
    ).toBeNull();
    expect(
      await getPurchaseOrderPrintService(people.requester, placed.orderId),
    ).toBeNull();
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
    expect(order?.sourceRfNumber).toMatch(/^RF-/);
    expect(order?.supplierContactPerson).toBe("Form Contact");
    expect(order?.supplierContactDetails).toBe("form@supplier.test");
    expect(order?.supplierAddress).toBe("Mandaue City, Cebu");
    expect(order?.deliveryAddress).toBe("Test workshop");
    expect(order?.expectedDeliveryDate?.toISOString().slice(0, 10)).toBe(
      "2026-12-20",
    );
    expect(
      await getPurchaseOrderPrintService(other, chain.orderId),
    ).toBeNull();
    expect(
      await getPurchaseOrderPrintService(people.purchasing_staff, chain.orderId),
    ).not.toBeNull();
  });

  it("omits details the purchase order does not have", async () => {
    const placed = await reorderChain("placed");

    const order = await getPurchaseOrderPrintService(
      people.purchasing_staff,
      placed.orderId,
    );

    expect(order).not.toBeNull();
    expect(order?.supplierContactPerson).toBeNull();
    expect(order?.supplierContactDetails).toBeNull();
    expect(order?.supplierAddress).toBeNull();
    expect(order?.deliveryAddress).toBeNull();
    expect(order?.expectedDeliveryDate).toBeNull();
  });
});
