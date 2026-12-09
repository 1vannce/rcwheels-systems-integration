import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  acknowledgementReceipts,
  dispatches,
  internalDiscrepancies,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  returnLines,
  returns,
  roles,
  supplierDiscrepancies,
  supplierReceiptLines,
  supplierReceipts,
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
import {
  createDispatchLine,
  createItem,
  createRequisitionLine,
  createReturnLine,
} from "@/test/stock-fixtures";

import type { InternalDiscrepancy } from "../types/delivery.type";
import type { SupplierDiscrepancy } from "../types/supplier-discrepancy.type";
import type { ReturnFormHeader } from "../repositories/delivery.form-row.repository";
import {
  getLinkedSupplierReceiptService,
  getRequesterDiscrepancyPrintService,
  getReturnPrintService,
  getSupplierDiscrepancyPrintService,
  listDeliveryChainRowsForPurchaseOrderService,
  listDeliveryChainRowsService,
  listDeliveryFormRowsService,
  toInternalDiscrepancyFormRow,
  toReturnFormRow,
  toSupplierDiscrepancyFormRow,
  type DeliveryOrderLinks,
} from "./delivery.form-rows.service";

const orderLinks: DeliveryOrderLinks = {
  anchorRequisitionId: 42,
  order: { reference: "PO-0007", href: "/purchasing/orders/7/print" },
  rfReference: "RF-2026-12-0042",
};

it("maps an SDR to a register row", () => {
  const sdr: SupplierDiscrepancy = {
    supplierDiscrepancyId: 4,
    purchaseOrderId: 7,
    purchaseOrderLineId: 9,
    supplierReceiptLineId: null,
    supplierName: "Test Supplier",
    itemCode: "ITEM-1",
    itemName: "Test item",
    unit: "pc",
    affectedQty: "1.000",
    outstandingQty: "2.000",
    problem: "Damaged",
    status: "open",
    resolutionAction: null,
    reportedBy: 3,
    reportedByName: "Test Custodian",
    reportedAt: new Date("2026-12-05T02:00:00Z"),
    commitment: null,
  };

  const row = toSupplierDiscrepancyFormRow(sdr, orderLinks);

  expect(row.key).toBe("supplier_discrepancy:4");
  // The row names its source RF, so searching by RF number finds it.
  expect(row.title).toContain("RF-2026-12-0042");
  expect(row.sourceHref).toBe("/purchasing/orders/7/print");
  expect(row.href).toBe("/delivery/sdr/4/print");
  expect(row.reference).toBe("SDR-0004");
  expect(row.anchorRequisitionId).toBe(42);
  expect(row.anchorPurchaseOrderId).toBe(7);
  expect(row.waitingForRoles).toEqual(["inventory_custodian", "purchasing_staff"]);
});

it("maps an RDR to a register row", () => {
  const rdr: InternalDiscrepancy = {
    internalDiscrepancyId: 6,
    dispatchLineId: 3,
    requisitionId: 42,
    rfNumber: "RF-202612-042",
    requesterName: "Test Requester",
    approverId: 8,
    itemCode: "ITEM-1",
    itemName: "Test item",
    unit: "pc",
    affectedQty: "1.000",
    returnedQty: "1.000",
    problem: "Wrong item",
    status: "pending_resolution",
    resolutionAction: null,
    reportedBy: 7,
    reportedByName: "Test Requester",
    reportedAt: new Date("2026-12-06T02:00:00Z"),
  };

  const row = toInternalDiscrepancyFormRow(rdr, {
    reference: "RF-202612-042",
    href: "/requisitions/42/print",
  });

  expect(row.reference).toBe("RDR-0006");
  expect(row.href).toBe("/delivery/rdr/6/print");
  expect(row.sourceHref).toBe("/requisitions/42/print");
  expect(toInternalDiscrepancyFormRow(rdr, null).sourceHref).toBeNull();
  expect(row.module).toBe("Delivery");
  expect(row.waitingForRoles).toEqual(["requisition_approver"]);
  expect(row.anchorRequisitionId).toBe(42);
});

it("maps a return to a register row", () => {
  const header: ReturnFormHeader = {
    returnId: 2,
    internalDiscrepancyId: 6,
    requisitionId: 42,
    requisitionSubmittedAt: new Date("2026-12-01T02:00:00Z"),
    receivedBy: 3,
    receivedByName: "Test Custodian",
    returnedAt: new Date("2026-12-06T03:00:00Z"),
    itemCodes: "ITEM-1",
    itemNames: "Test item",
    units: "pc",
    returnedQty: "1.000",
    lineCount: 1,
    pendingInspectionCount: 1,
  };

  const row = toReturnFormRow(header, null, true);

  expect(row.reference).toBe("RT-0002");
  expect(row.statusLabel).toBe("Awaiting inspection");
  expect(row.waitingForRoles).toEqual(["inventory_custodian"]);
  expect(row.href).toBe("/delivery/return-inspection");
  expect(row.printHref).toBe("/delivery/returns/2/print");

  // A reader without the inspection queue opens the read-only return sheet.
  const readOnly = toReturnFormRow(header, null, false);
  expect(readOnly.href).toBe("/delivery/returns/2/print");
  expect(readOnly.printHref).toBe("/delivery/returns/2/print");
});

describeWithDatabase("delivery form rows", () => {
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

  async function deliveryChain() {
    const itemId = await createItem("DL-ROW", "10");
    const request = await createRequisitionLine(people.requester.userId, itemId, "5");
    const dispatchLineId = await createDispatchLine(
      people.inventory_custodian.userId,
      request,
      "5",
    );

    const [dispatch] = await db
      .select()
      .from(dispatches)
      .where(eq(dispatches.requisitionId, request.requisitionId));
    const [receipt] = await db
      .insert(acknowledgementReceipts)
      .values({
        dispatchId: dispatch.dispatchId,
        preparedBy: people.inventory_custodian.userId,
      })
      .returning();

    await createReturnLine(people.requester.userId, dispatchLineId, "1");

    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Delivery Supplier" })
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
    const [supplierReceipt] = await db
      .insert(supplierReceipts)
      .values({
        purchaseOrderId: order.purchaseOrderId,
        receivedBy: people.inventory_custodian.userId,
        deliveryReceiptNo: "DR-ROW",
      })
      .returning();
    await db.insert(supplierReceiptLines).values({
      supplierReceiptId: supplierReceipt.supplierReceiptId,
      purchaseOrderLineId: orderLine.purchaseOrderLineId,
      deliveredQty: "4",
      acceptedQty: "4",
      inspectionNotes: "One box dented",
    });
    const [sdr] = await db
      .insert(supplierDiscrepancies)
      .values({
        purchaseOrderLineId: orderLine.purchaseOrderLineId,
        reportedBy: people.inventory_custodian.userId,
        problem: "Short delivery",
        affectedQty: "1",
      })
      .returning();
    const [rdr] = await db
      .select()
      .from(internalDiscrepancies)
      .where(eq(internalDiscrepancies.dispatchLineId, dispatchLineId));
    const [returnRow] = await db
      .select()
      .from(returns)
      .where(eq(returns.internalDiscrepancyId, rdr.internalDiscrepancyId));

    return {
      requisitionId: request.requisitionId,
      purchaseOrderId: order.purchaseOrderId,
      returnId: returnRow.returnId,
      supplierReceiptId: supplierReceipt.supplierReceiptId,
      itemId,
      supplierId: supplier.supplierId,
      acknowledgementReceiptId: receipt.acknowledgementReceiptId,
      supplierDiscrepancyId: sdr.supplierDiscrepancyId,
      internalDiscrepancyId: rdr.internalDiscrepancyId,
    };
  }

  it("filters every delivery form by its anchor", async () => {
    const chain = await deliveryChain();
    const other = await secondRequester();

    const requesterRows = await listDeliveryFormRowsService(people.requester);
    expect(new Set(requesterRows.map((row) => row.formType))).toEqual(
      new Set([
        "acknowledgement_receipt",
        "internal_discrepancy",
        "return",
        "supplier_receipt",
        "supplier_discrepancy",
      ]),
    );

    expect(await listDeliveryFormRowsService(other)).toEqual([]);

    const custodianRows = await listDeliveryFormRowsService(people.inventory_custodian);
    expect(custodianRows.length).toBeGreaterThanOrEqual(requesterRows.length);

    const requestChain = await listDeliveryChainRowsService(
      people.requester,
      chain.requisitionId,
    );
    expect(new Set(requestChain.map((row) => row.formType))).toEqual(
      new Set([
        "acknowledgement_receipt",
        "internal_discrepancy",
        "return",
        "supplier_receipt",
        "supplier_discrepancy",
      ]),
    );

    const orderChain = await listDeliveryChainRowsForPurchaseOrderService(
      people.inventory_custodian,
      chain.purchaseOrderId,
    );
    expect(orderChain.map((row) => row.formType).sort()).toEqual([
      "supplier_discrepancy",
      "supplier_receipt",
    ]);
  });

  it("caps delivery rows after the access filter", async () => {
    const chain = await deliveryChain();
    // 100 newer SDRs on a reorder PO the requester has no link to.
    const [requestHeader] = await db
      .insert(purchaseRequisitions)
      .values({ requestedBy: people.inventory_custodian.userId, requestReason: "reorder" })
      .returning();
    const [requestLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: requestHeader.purchaseRequisitionId,
        itemId: chain.itemId,
        requestedQty: "5",
      })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({ supplierId: chain.supplierId, preparedBy: people.purchasing_staff.userId })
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
    await db.insert(supplierDiscrepancies).values(
      Array.from({ length: 100 }, () => ({
        purchaseOrderLineId: orderLine.purchaseOrderLineId,
        reportedBy: people.inventory_custodian.userId,
        problem: "Damaged",
        affectedQty: "1",
      })),
    );

    const requesterRows = await listDeliveryFormRowsService(people.requester);
    expect(requesterRows.map((row) => row.key)).toContain(
      `supplier_discrepancy:${chain.supplierDiscrepancyId}`,
    );

    const requestChain = await listDeliveryChainRowsService(
      people.inventory_custodian,
      chain.requisitionId,
    );
    expect(requestChain.map((row) => row.key)).toContain(
      `supplier_discrepancy:${chain.supplierDiscrepancyId}`,
    );
  });

  it("builds row links for each viewer and opens linked receipts read-only", async () => {
    const chain = await deliveryChain();
    const other = await secondRequester();

    const requesterRows = await listDeliveryFormRowsService(people.requester);
    const receiptRow = requesterRows.find((row) => row.formType === "supplier_receipt");
    expect(receiptRow?.sourceHref).toBe(`/purchasing/orders/${chain.purchaseOrderId}/print`);
    expect(receiptRow?.href).toBe(`/delivery/receipts/${chain.supplierReceiptId}`);
    expect(receiptRow?.title).toMatch(/RF-/);
    expect(requesterRows.find((row) => row.formType === "return")?.href).toBe(
      `/delivery/returns/${chain.returnId}/print`,
    );
    expect(
      requesterRows.find((row) => row.formType === "internal_discrepancy")?.sourceHref,
    ).toBe(`/requisitions/${chain.requisitionId}`);

    const custodianRows = await listDeliveryFormRowsService(people.inventory_custodian);
    expect(custodianRows.find((row) => row.formType === "return")?.href).toBe(
      "/delivery/return-inspection",
    );

    const purchasingRows = await listDeliveryFormRowsService(people.purchasing_staff);
    expect(
      purchasingRows.find((row) => row.formType === "supplier_receipt")?.sourceHref,
    ).toBe(`/purchasing/orders/${chain.purchaseOrderId}`);
    expect(
      purchasingRows.find((row) => row.formType === "internal_discrepancy")?.sourceHref,
    ).toBe(`/requisitions/${chain.requisitionId}/print`);

    const linkedReceipt = await getLinkedSupplierReceiptService(
      people.requester,
      chain.supplierReceiptId,
    );
    expect(linkedReceipt).not.toBeNull();
    expect(linkedReceipt?.lines.map((line) => line.inspectionNotes)).toEqual([null]);
    expect(
      await getLinkedSupplierReceiptService(
        people.inventory_manager,
        chain.supplierReceiptId,
      ),
    ).not.toBeNull();
    expect(await getLinkedSupplierReceiptService(other, chain.supplierReceiptId)).toBeNull();
  });

  it("keeps staff resolution notes off linked readers' sheets", async () => {
    const chain = await deliveryChain();
    await db
      .update(supplierDiscrepancies)
      .set({ resolutionAction: "Supplier credit note" })
      .where(eq(supplierDiscrepancies.supplierDiscrepancyId, chain.supplierDiscrepancyId));
    await db
      .update(internalDiscrepancies)
      .set({ resolutionAction: "Replace from stock" })
      .where(eq(internalDiscrepancies.internalDiscrepancyId, chain.internalDiscrepancyId));

    const requesterSdr = await getSupplierDiscrepancyPrintService(
      people.requester,
      chain.supplierDiscrepancyId,
    );
    expect(requesterSdr).not.toBeNull();
    expect(requesterSdr?.resolutionAction).toBeNull();

    const purchasingSdr = await getSupplierDiscrepancyPrintService(
      people.purchasing_staff,
      chain.supplierDiscrepancyId,
    );
    expect(purchasingSdr?.resolutionAction).toBe("Supplier credit note");

    const requesterRdr = await getRequesterDiscrepancyPrintService(
      people.requester,
      chain.internalDiscrepancyId,
    );
    expect(requesterRdr?.resolutionAction).toBe("Replace from stock");

    const linkedRdr = await getRequesterDiscrepancyPrintService(
      people.purchasing_staff,
      chain.internalDiscrepancyId,
    );
    expect(linkedRdr).not.toBeNull();
    expect(linkedRdr?.resolutionAction).toBeNull();
  });

  it("serves return print data only to anchor readers", async () => {
    const chain = await deliveryChain();
    const other = await secondRequester();

    const requesterReturn = await getReturnPrintService(
      people.requester,
      chain.returnId,
    );
    expect(requesterReturn?.problem).toBe("Test");
    expect(requesterReturn?.lines).toHaveLength(1);

    expect(await getReturnPrintService(other, chain.returnId)).toBeNull();

    const linkedReturn = await getReturnPrintService(
      people.purchasing_staff,
      chain.returnId,
    );
    expect(linkedReturn).not.toBeNull();
    expect(linkedReturn?.problem).toBeNull();

    expect(
      await getReturnPrintService(people.inventory_custodian, chain.returnId),
    ).not.toBeNull();
  });

  it("keeps an uncertain return awaiting inspection", async () => {
    const chain = await deliveryChain();

    await db
      .update(returnLines)
      .set({ condition: "hold", inspectedAt: new Date() })
      .where(eq(returnLines.returnId, chain.returnId));

    const rows = await listDeliveryFormRowsService(people.inventory_custodian);
    const returnRow = rows.find((row) => row.formType === "return");

    expect(returnRow?.statusLabel).toBe("Awaiting inspection");
  });

  it("serves SDR and RDR print data only to allowed readers", async () => {
    const chain = await deliveryChain();
    const other = await secondRequester();

    const sdr = await getSupplierDiscrepancyPrintService(
      people.requester,
      chain.supplierDiscrepancyId,
    );
    expect(sdr).not.toBeNull();
    expect(Object.keys(sdr ?? {})).not.toContain("problem");
    expect(
      await getSupplierDiscrepancyPrintService(other, chain.supplierDiscrepancyId),
    ).toBeNull();

    const rdr = await getRequesterDiscrepancyPrintService(
      people.requester,
      chain.internalDiscrepancyId,
    );
    expect(rdr?.problem).toBeTruthy();
    expect(
      await getRequesterDiscrepancyPrintService(other, chain.internalDiscrepancyId),
    ).toBeNull();

    const linkedRdr = await getRequesterDiscrepancyPrintService(
      people.purchasing_staff,
      chain.internalDiscrepancyId,
    );
    expect(linkedRdr).not.toBeNull();
    expect(linkedRdr?.problem).toBeNull();
  });
});
