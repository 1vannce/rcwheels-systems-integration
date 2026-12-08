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
  getRequesterDiscrepancyPrintService,
  getSupplierDiscrepancyPrintService,
  listDeliveryChainRowsForPurchaseOrderService,
  listDeliveryChainRowsService,
  listDeliveryFormRowsService,
  toInternalDiscrepancyFormRow,
  toReturnFormRow,
  toSupplierDiscrepancyFormRow,
} from "./delivery.form-rows.service";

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

  const row = toSupplierDiscrepancyFormRow(sdr, 42);

  expect(row.key).toBe("supplier_discrepancy:4");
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

  const row = toInternalDiscrepancyFormRow(rdr);

  expect(row.reference).toBe("RDR-0006");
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

  const row = toReturnFormRow(header);

  expect(row.reference).toBe("RT-0002");
  expect(row.statusLabel).toBe("Awaiting inspection");
  expect(row.waitingForRoles).toEqual(["inventory_custodian"]);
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

    return {
      requisitionId: request.requisitionId,
      purchaseOrderId: order.purchaseOrderId,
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
