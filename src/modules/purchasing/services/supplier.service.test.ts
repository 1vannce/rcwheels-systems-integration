import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  supplierDiscrepancies,
  supplierReceiptLines,
  supplierReceipts,
  suppliers,
} from "@/db/schema";
import {
  appRoles,
  BlockedActionError,
  type AppRole,
  type AppUser,
} from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem } from "@/test/stock-fixtures";

import {
  createSupplierService,
  listSupplierEvaluationsService,
  listSuppliersService,
  updateSupplierService,
} from "./supplier.service";

const nonPurchasingRoles = appRoles.filter((role) => role !== "purchasing_staff");

describeWithDatabase("supplier service", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  it("lists suppliers in name order with their contact details", async () => {
    await db.insert(suppliers).values([
      {
        supplierName: "Zeta Tire Supply",
        contactPerson: "Zoe Santos",
        contactDetails: "zoe@zeta.test",
        address: "Cebu City",
      },
      {
        supplierName: "Alpha Wheel Trading",
        contactPerson: null,
        contactDetails: null,
        address: null,
      },
    ]);

    const result = await listSuppliersService();

    expect(result).toEqual([
      {
        supplierId: 2,
        supplierName: "Alpha Wheel Trading",
        contactPerson: null,
        contactDetails: null,
        address: null,
      },
      {
        supplierId: 1,
        supplierName: "Zeta Tire Supply",
        contactPerson: "Zoe Santos",
        contactDetails: "zoe@zeta.test",
        address: "Cebu City",
      },
    ]);
  });

  it("returns an empty list when no suppliers exist", async () => {
    await expect(listSuppliersService()).resolves.toEqual([]);
  });

  it("lets Purchasing Staff create and edit a supplier with audit entries", async () => {
    const { supplierId } = await createSupplierService(people.purchasing_staff, {
      supplierName: "Cebu Brake Supply",
      contactPerson: "Ana Cruz",
      contactDetails: "ana@cebupart.test",
      address: "Mandaue City",
    });

    await updateSupplierService(people.purchasing_staff, {
      supplierId,
      supplierName: "Cebu Brake & Tire Supply",
      contactPerson: "Ana Reyes",
      contactDetails: "0917-555-0199",
      address: "Cebu City",
    });

    const list = await listSuppliersService();

    expect(list).toEqual([
      {
        supplierId,
        supplierName: "Cebu Brake & Tire Supply",
        contactPerson: "Ana Reyes",
        contactDetails: "0917-555-0199",
        address: "Cebu City",
      },
    ]);

    const audits = await db.select().from(auditLog).orderBy(auditLog.auditId);

    expect(audits.map((row) => row.action)).toEqual([
      "supplier.create",
      "supplier.update",
    ]);
  });

  it("blocks duplicate supplier names (case-insensitive) on create and edit", async () => {
    const { supplierId: firstId } = await createSupplierService(
      people.purchasing_staff,
      {
        supplierName: "Sugbo Tire Trading",
        contactPerson: null,
        contactDetails: null,
        address: null,
      },
    );
    const { supplierId: secondId } = await createSupplierService(
      people.purchasing_staff,
      {
        supplierName: "Visayas Wheel Supply",
        contactPerson: null,
        contactDetails: null,
        address: null,
      },
    );

    await expect(
      createSupplierService(people.purchasing_staff, {
        supplierName: "sugbo tire trading",
        contactPerson: null,
        contactDetails: null,
        address: null,
      }),
    ).rejects.toThrow(BlockedActionError);

    await expect(
      updateSupplierService(people.purchasing_staff, {
        supplierId: secondId,
        supplierName: "SUGBO TIRE TRADING",
        contactPerson: null,
        contactDetails: null,
        address: null,
      }),
    ).rejects.toThrow(BlockedActionError);

    // Updating a supplier while keeping its own name (different casing) succeeds.
    await expect(
      updateSupplierService(people.purchasing_staff, {
        supplierId: firstId,
        supplierName: "Sugbo Tire Trading",
        contactPerson: "Elena Ramos",
        contactDetails: null,
        address: null,
      }),
    ).resolves.toBeUndefined();

    const blockedRows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "blocked:supplier.create"));

    expect(blockedRows).toHaveLength(1);
  });

  it("blocks non-purchasing roles from creating or editing suppliers and audits attempts", async () => {
    const { supplierId } = await createSupplierService(people.purchasing_staff, {
      supplierName: "Mactan Auto Parts",
      contactPerson: null,
      contactDetails: null,
      address: null,
    });

    for (const role of nonPurchasingRoles) {
      await expect(
        createSupplierService(people[role], {
          supplierName: `Unauthorized ${role}`,
          contactPerson: null,
          contactDetails: null,
          address: null,
        }),
      ).rejects.toThrow(BlockedActionError);

      await expect(
        updateSupplierService(people[role], {
          supplierId,
          supplierName: "Hijacked Name",
          contactPerson: null,
          contactDetails: null,
          address: null,
        }),
      ).rejects.toThrow(BlockedActionError);
    }

    const audits = await db.select().from(auditLog);
    const blockedCreate = audits.filter((a) => a.action === "blocked:supplier.create");
    const blockedUpdate = audits.filter((a) => a.action === "blocked:supplier.update");

    expect(blockedCreate).toHaveLength(nonPurchasingRoles.length);
    expect(blockedUpdate).toHaveLength(nonPurchasingRoles.length);
  });

  it("computes supplier evaluation metrics from POs, supplier receipts, and SDRs", async () => {
    const itemId = await createItem("SUP-EVAL-1", "0");
    const { supplierId: goodSupplierId } = await createSupplierService(
      people.purchasing_staff,
      {
        supplierName: "Alpha Reliable Supply",
        contactPerson: "Marco Tan",
        contactDetails: "marco@alpha.test",
        address: "Cebu",
      },
    );
    const { supplierId: idleSupplierId } = await createSupplierService(
      people.purchasing_staff,
      {
        supplierName: "Beta Unused Supply",
        contactPerson: null,
        contactDetails: null,
        address: null,
      },
    );

    const [pr] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
        status: "covered",
      })
      .returning();
    const [prLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: pr.purchaseRequisitionId,
        itemId,
        requestedQty: "20",
      })
      .returning();

    const orderedAt = new Date("2026-11-28T02:00:00.000Z");
    const receivedAt = new Date("2026-11-30T04:00:00.000Z");

    // 1) Closed PO with partial cancel (ordered 10, cancelled 2 => committed 8 * 100.00 = 800.00) + 50.00 delivery - 30.00 discount
    const [closedPo] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: goodSupplierId,
        preparedBy: people.purchasing_staff.userId,
        approvedBy: people.accounting_associate.userId,
        status: "closed",
        orderedAt,
        deliveryFee: "50.00",
        discount: "30.00",
      })
      .returning();
    const [closedLine] = await db
      .insert(purchaseOrderLines)
      .values({
        purchaseOrderId: closedPo.purchaseOrderId,
        purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
        orderedQty: "10",
        cancelledQty: "2",
        unitPrice: "100.00",
      })
      .returning();

    // 2) Draft pending approval PO (should count toward totalOrderCount, NOT committed value)
    const [draftPo] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: goodSupplierId,
        preparedBy: people.purchasing_staff.userId,
        status: "pending_approval",
        deliveryFee: "25.00",
        discount: "0.00",
      })
      .returning();
    await db.insert(purchaseOrderLines).values({
      purchaseOrderId: draftPo.purchaseOrderId,
      purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
      orderedQty: "5",
      unitPrice: "200.00",
    });

    // Receipt: 10 delivered, 8 accepted, 2 rejected => 80% acceptance rate
    const [receipt] = await db
      .insert(supplierReceipts)
      .values({
        purchaseOrderId: closedPo.purchaseOrderId,
        receivedBy: people.inventory_custodian.userId,
        deliveryReceiptNo: "DR-101",
        receivedAt,
      })
      .returning();
    const [receiptLine] = await db
      .insert(supplierReceiptLines)
      .values({
        supplierReceiptId: receipt.supplierReceiptId,
        purchaseOrderLineId: closedLine.purchaseOrderLineId,
        deliveredQty: "10",
        acceptedQty: "8",
        rejectedQty: "2",
      })
      .returning();

    // Two SDRs: 1 open, 1 resolved
    await db.insert(supplierDiscrepancies).values([
      {
        purchaseOrderLineId: closedLine.purchaseOrderLineId,
        supplierReceiptLineId: receiptLine.supplierReceiptLineId,
        reportedBy: people.inventory_custodian.userId,
        problem: "Damaged sidewall",
        affectedQty: "2",
        status: "open",
      },
      {
        purchaseOrderLineId: closedLine.purchaseOrderLineId,
        supplierReceiptLineId: null,
        reportedBy: people.inventory_custodian.userId,
        problem: "Short delivery",
        affectedQty: "2",
        status: "resolved",
      },
    ]);

    const adminEvaluations = await listSupplierEvaluationsService(
      people.system_administrator,
    );
    expect(adminEvaluations).toHaveLength(2);
    expect(adminEvaluations[0]).toEqual({
      supplierId: goodSupplierId,
      supplierName: "Alpha Reliable Supply",
      contactPerson: "Marco Tan",
      contactDetails: "marco@alpha.test",
      address: "Cebu",
      totalOrderCount: 2,
      openOrderCount: 0,
      placedOrCompletedOrderCount: 1,
      closedOrderCount: 1,
      cancelledOrderCount: 0,
      totalCommittedValue: "820.00",
      receiptCount: 1,
      deliveredQty: "10.000",
      acceptedQty: "8.000",
      rejectedQty: "2.000",
      acceptanceRatePercent: 80,
      discrepancyCount: 2,
      openDiscrepancyCount: 1,
      lastOrderedAt: orderedAt,
      lastReceivedAt: receivedAt,
    });

    expect(adminEvaluations[1]).toEqual({
      supplierId: idleSupplierId,
      supplierName: "Beta Unused Supply",
      contactPerson: null,
      contactDetails: null,
      address: null,
      totalOrderCount: 0,
      openOrderCount: 0,
      placedOrCompletedOrderCount: 0,
      closedOrderCount: 0,
      cancelledOrderCount: 0,
      totalCommittedValue: "0.00",
      receiptCount: 0,
      deliveredQty: "0.000",
      acceptedQty: "0.000",
      rejectedQty: "0.000",
      acceptanceRatePercent: null,
      discrepancyCount: 0,
      openDiscrepancyCount: 0,
      lastOrderedAt: null,
      lastReceivedAt: null,
    });

    // Roles without purchasing-supplier-list access receive an empty list.
    await expect(
      listSupplierEvaluationsService(people.requester),
    ).resolves.toEqual([]);
  });
});
