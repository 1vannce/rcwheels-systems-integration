import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  supplierCommitments,
  supplierDiscrepancies,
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

import {
  insertPurchaseOrder,
  insertPurchaseOrderLines,
  insertPurchaseOrderRevision,
} from "../repositories/purchase-order.repository";
import { serializePurchaseOrderSnapshot } from "../utils/purchase-order-snapshot.util";
import { getPurchaseOrderReviewContextService } from "./purchase-order.review-context.service";
import {
  createSupplierQuoteService,
  reviseSupplierQuoteService,
} from "./supplier-quote.service";

describeWithDatabase("purchase order review context service", () => {
  let people: Record<AppRole, AppUser>;
  let sequence = 0;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
    sequence = 0;
  });

  afterAll(closeDatabase);

  async function setupPo(
    options: { version?: 1 | 2; malformedCurrent?: boolean } = {},
  ) {
    sequence += 1;
    const itemCode = `PO-CTX-${sequence}`;
    const itemId = await createItem(itemCode, "0");
    const request = await createRequisitionLine(
      people.requester.userId,
      itemId,
      "10",
    );
    const [supplier] = await db
      .insert(suppliers)
      .values({
        supplierName: "Sugbo Tire Trading",
        contactPerson: "Elena Ramos",
        contactDetails: "elena@sugbotire.test",
        address: "Mandaue City, Cebu",
      })
      .returning();
    const [pr] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
        status: "open",
      })
      .returning();
    const [prLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: pr.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId,
        requestedQty: "10",
      })
      .returning();
    const purchaseOrderId = await insertPurchaseOrder(db, {
      supplierId: supplier.supplierId,
      preparedBy: people.purchasing_staff.userId,
      deliveryTerms: "Deliver to Bay 2",
    });
    const [purchaseOrderLine] = await insertPurchaseOrderLines(
      db,
      purchaseOrderId,
      [
        {
          purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
          orderedQty: "6",
          unitPrice: "1500",
        },
      ],
    );

    const snapshotLine = {
      purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
      itemId,
      itemCode,
      itemName: `Test ${itemCode}`,
      unit: "pc",
      orderedQty: "6",
      unitPrice: "1500",
    };

    await insertPurchaseOrderRevision(db, {
      purchaseOrderId,
      versionNo: 1,
      changedBy: people.purchasing_staff.userId,
      snapshot: serializePurchaseOrderSnapshot({
        supplier,
        deliveryTerms: "Deliver to Bay 2",
        lines: [snapshotLine],
      }),
    });

    let revisedSupplier = supplier;

    if (options.version === 2 || options.malformedCurrent) {
      const [secondSupplier] = await db
        .insert(suppliers)
        .values({
          supplierName: "Cebu Parts Depot",
          contactPerson: "Mark Lim",
          contactDetails: "mark@cebuparts.test",
          address: "Cebu City",
        })
        .returning();

      revisedSupplier = secondSupplier;

      await db
        .update(purchaseOrders)
        .set({ currentVersion: 2, supplierId: secondSupplier.supplierId })
        .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
      await db
        .update(purchaseOrderLines)
        .set({ orderedQty: "4", unitPrice: "1600" })
        .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId));

      await insertPurchaseOrderRevision(db, {
        purchaseOrderId,
        versionNo: 2,
        changedBy: people.purchasing_staff.userId,
        snapshot: options.malformedCurrent
          ? "{not json"
          : serializePurchaseOrderSnapshot({
              supplier: secondSupplier,
              deliveryTerms: "Deliver to Bay 4",
              lines: [
                {
                  ...snapshotLine,
                  orderedQty: "4",
                  unitPrice: "1600",
                },
              ],
            }),
      });
    }

    return {
      purchaseOrderId,
      purchaseRequisitionId: pr.purchaseRequisitionId,
      purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
      purchaseOrderLineId: purchaseOrderLine.purchaseOrderLineId,
      revisedSupplier,
    };
  }

  async function addSdr(
    purchaseOrderLineId: number,
    options: {
      agreedAction?: string;
      status?: "open" | "agreed" | "resolved";
      affectedQty?: string;
      committedQty?: string;
    } = {},
  ) {
    const [report] = await db
      .insert(supplierDiscrepancies)
      .values({
        purchaseOrderLineId,
        reportedBy: people.inventory_custodian.userId,
        problem: "Supplier cannot deliver the balance.",
        affectedQty: options.affectedQty ?? "2",
        status: options.status ?? "agreed",
      })
      .returning();

    await db.insert(supplierCommitments).values({
      supplierDiscrepancyId: report.supplierDiscrepancyId,
      agreedAction: options.agreedAction ?? "cancel",
      committedQty: options.committedQty ?? "2",
      expectedDeliveryDate: new Date("2026-12-15"),
    });

    return report;
  }

  it("returns the PO, supplier, source PR, and version diff for Accounting", async () => {
    const source = await setupPo({ version: 2 });

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context).not.toBeNull();
    expect(context?.order.currentVersion).toBe(2);
    expect(context?.supplier).toMatchObject({
      supplierId: source.revisedSupplier.supplierId,
      supplierName: "Cebu Parts Depot",
      contactPerson: "Mark Lim",
    });
    expect(context?.sourcePurchaseRequisition).toMatchObject({
      purchaseRequisitionId: source.purchaseRequisitionId,
      requestedByName: "Test inventory_custodian",
      requestReason: "shortage",
      status: "open",
    });
    expect(context?.snapshotUnavailable).toBe(false);
    expect(context?.versionDiff).toMatchObject({
      hasChanges: true,
      supplierChanged: true,
      previousSupplierName: "Sugbo Tire Trading",
      supplierName: "Cebu Parts Depot",
      deliveryTermsChanged: true,
      lineChanges: [
        expect.objectContaining({
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          change: "changed",
          previousOrderedQty: "6",
          orderedQty: "4",
          previousUnitPrice: "1500",
          unitPrice: "1600",
        }),
      ],
    });
  });

  it("returns the PO source quote, latest offers, and supplier metrics", async () => {
    const source = await setupPo();
    const sourceQuote = await createSupplierQuoteService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.revisedSupplier.supplierId,
        deliveryTerms: "Quote v1 terms",
        deliveryFee: "100.00",
        discount: "0.00",
        leadTimeDays: 4,
        expectedDeliveryDate: new Date("2026-12-20"),
        availabilityNote: null,
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            quotedQty: "6",
            unitPrice: "1400",
          },
        ],
      },
    );

    await db
      .update(purchaseOrderRevisions)
      .set({ sourceQuoteId: sourceQuote.quoteId })
      .where(
        and(
          eq(
            purchaseOrderRevisions.purchaseOrderId,
            source.purchaseOrderId,
          ),
          eq(purchaseOrderRevisions.versionNo, 1),
        ),
      );

    const latestQuote = await reviseSupplierQuoteService(
      people.purchasing_staff,
      {
        quoteId: sourceQuote.quoteId,
        deliveryTerms: "Quote v2 terms",
        deliveryFee: "120.00",
        discount: "0.00",
        leadTimeDays: 3,
        expectedDeliveryDate: new Date("2026-12-19"),
        availabilityNote: null,
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            quotedQty: "6",
            unitPrice: "1450",
          },
        ],
      },
    );

    const [otherSupplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Other Quote Supplier" })
      .returning();
    await createSupplierQuoteService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      supplierId: otherSupplier.supplierId,
      deliveryTerms: null,
      deliveryFee: "0.00",
      discount: "0.00",
      leadTimeDays: null,
      expectedDeliveryDate: null,
      availabilityNote: null,
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          quotedQty: "6",
          unitPrice: "1500",
        },
      ],
    });

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context?.quoteComparison).not.toBeNull();
    expect(context?.quoteComparison?.sourceQuote).toMatchObject({
      quoteId: sourceQuote.quoteId,
      versionNo: 1,
      deliveryTerms: "Quote v1 terms",
      deliveryFee: "100.00",
      discount: "0.00",
    });
    expect(context?.quoteComparison?.quotes).toHaveLength(2);
    expect(
      context?.quoteComparison?.quotes.find(
        (quote) => quote.supplierId === source.revisedSupplier.supplierId,
      ),
    ).toMatchObject({
      quoteId: latestQuote.quoteId,
      versionNo: 2,
      deliveryFee: "120.00",
      discount: "0.00",
    });
    expect(
      context?.quoteComparison?.suppliers
        .map((supplier) => supplier.supplierId)
        .sort((a, b) => a - b),
    ).toEqual(
      [source.revisedSupplier.supplierId, otherSupplier.supplierId].sort(
        (a, b) => a - b,
      ),
    );
  });

  it("allows the system administrator to read the context", async () => {
    const source = await setupPo();

    const context = await getPurchaseOrderReviewContextService(
      people.system_administrator,
      source.purchaseOrderId,
    );

    expect(context).not.toBeNull();
  });

  it.each(["purchasing_staff", "requester", "inventory_custodian"] as const)(
    "returns null for %s",
    async (role) => {
      const source = await setupPo();

      await expect(
        getPurchaseOrderReviewContextService(
          people[role],
          source.purchaseOrderId,
        ),
      ).resolves.toBeNull();
    },
  );

  it("returns no diff for the first version", async () => {
    const source = await setupPo();

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context?.versionDiff).toBeNull();
    expect(context?.snapshotUnavailable).toBe(false);
  });

  it("does not fail when the current snapshot is malformed", async () => {
    const source = await setupPo({ malformedCurrent: true });

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context?.snapshotUnavailable).toBe(true);
    expect(context?.versionDiff).toBeNull();
  });

  it("returns null for a missing purchase order", async () => {
    await expect(
      getPurchaseOrderReviewContextService(people.accounting_associate, 999999),
    ).resolves.toBeNull();
  });

  it("returns an agreed cancel report for the Accounting review", async () => {
    const source = await setupPo();
    const report = await addSdr(source.purchaseOrderLineId);

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context?.cancelRequests).toEqual([
      expect.objectContaining({
        supplierDiscrepancyId: report.supplierDiscrepancyId,
        purchaseOrderLineId: source.purchaseOrderLineId,
        affectedQty: "2.000",
        committedQty: "2.000",
        problem: "Supplier cannot deliver the balance.",
        commitmentStatus: "open",
      }),
    ]);
  });

  it("does not leak replace or credit commitments into cancellation requests", async () => {
    const source = await setupPo();
    await addSdr(source.purchaseOrderLineId, { agreedAction: "replace" });
    await addSdr(source.purchaseOrderLineId, { agreedAction: "credit" });

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );

    expect(context?.cancelRequests).toEqual([]);
  });

  it("does not leak another purchase order's cancellation request", async () => {
    const source = await setupPo();
    const other = await setupPo();
    const otherReport = await addSdr(other.purchaseOrderLineId);

    const context = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      source.purchaseOrderId,
    );
    const otherContext = await getPurchaseOrderReviewContextService(
      people.accounting_associate,
      other.purchaseOrderId,
    );

    expect(context?.cancelRequests).toEqual([]);
    expect(otherContext?.cancelRequests).toEqual([
      expect.objectContaining({
        supplierDiscrepancyId: otherReport.supplierDiscrepancyId,
      }),
    ]);
  });
});
