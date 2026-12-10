import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  notifications,
  purchaseOrderLines,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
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

import { createPurchaseOrderService } from "./purchase-order.create.service";
import {
  createSupplierQuoteService,
  reviseSupplierQuoteService,
} from "./supplier-quote.service";

describeWithDatabase("purchase order create service", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function setupOpenPr(options: { status?: "open" | "covered" | "cancelled"; quantity?: string; itemCode?: string } = {}) {
    const itemId = await createItem(options.itemCode ?? "PO-SVC-1", "0");
    const request = await createRequisitionLine(
      people.requester.userId,
      itemId,
      options.quantity ?? "10",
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
        status: options.status ?? "open",
      })
      .returning();
    const [line] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: pr.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId,
        requestedQty: options.quantity ?? "10",
      })
      .returning();

    return {
      itemId,
      supplierId: supplier.supplierId,
      purchaseRequisitionId: pr.purchaseRequisitionId,
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      requisitionId: request.requisitionId,
    };
  }

  it("creates a pending PO with version 1, audit, and Accounting notification", async () => {
    const source = await setupOpenPr();

    const { purchaseOrderId } = await createPurchaseOrderService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: "Deliver to Bay 2",
        deliveryFee: "150.00",
        discount: "100.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "6",
            unitPrice: "1500",
          },
        ],
      },
    );

    const [header] = await db
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
    const [line] = await db
      .select()
      .from(purchaseOrderLines)
      .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrderId));
    const [revision] = await db
      .select()
      .from(purchaseOrderRevisions)
      .where(eq(purchaseOrderRevisions.purchaseOrderId, purchaseOrderId));

    expect(header).toMatchObject({
      supplierId: source.supplierId,
      preparedBy: people.purchasing_staff.userId,
      status: "pending_approval",
      currentVersion: 1,
      deliveryTerms: "Deliver to Bay 2",
      deliveryFee: "150.00",
      discount: "100.00",
    });
    expect(line).toMatchObject({
      purchaseRequisitionLineId: source.purchaseRequisitionLineId,
      orderedQty: "6.000",
      unitPrice: "1500.00",
    });
    expect(revision).toMatchObject({
      versionNo: 1,
      changedBy: people.purchasing_staff.userId,
      budgetOk: null,
      sourceQuoteId: null,
    });
    expect(JSON.parse(revision.snapshot)).toMatchObject({
      supplier: { supplierId: source.supplierId, supplierName: "Sugbo Tire Trading" },
      deliveryTerms: "Deliver to Bay 2",
      deliveryFee: "150.00",
      discount: "100.00",
      sourceQuote: null,
      lines: [{ purchaseRequisitionLineId: source.purchaseRequisitionLineId, orderedQty: "6" }],
    });

    const alerts = await db.select().from(notifications);
    expect(alerts).toContainEqual(
      expect.objectContaining({
        recipientUserId: people.accounting_associate.userId,
        notificationType: "purchase_order_pending_approval",
        requisitionId: source.requisitionId,
      }),
    );

    const audits = await db.select().from(auditLog);
    expect(audits).toContainEqual(
      expect.objectContaining({
        action: "purchase_order.create",
        entityId: purchaseOrderId,
      }),
    );
  });

  it("records the source quote on version 1 and freezes it in the snapshot", async () => {
    const source = await setupOpenPr();
    const quote = await createSupplierQuoteService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      supplierId: source.supplierId,
      deliveryTerms: "Quote terms: deliver to Bay 2",
      deliveryFee: "100.00",
      discount: "0.00",
      leadTimeDays: 2,
      expectedDeliveryDate: new Date("2026-12-20"),
      availabilityNote: null,
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          quotedQty: "6",
          unitPrice: "1400",
        },
      ],
    });

    const { purchaseOrderId } = await createPurchaseOrderService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        sourceQuoteId: quote.quoteId,
        deliveryTerms: "PO terms: deliver to Bay 2",
        deliveryFee: "100.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "6",
            unitPrice: "1400",
          },
        ],
      },
    );

    const [revision] = await db
      .select()
      .from(purchaseOrderRevisions)
      .where(eq(purchaseOrderRevisions.purchaseOrderId, purchaseOrderId));

    expect(revision.sourceQuoteId).toBe(quote.quoteId);
    expect(JSON.parse(revision.snapshot)).toMatchObject({
      deliveryTerms: "PO terms: deliver to Bay 2",
      deliveryFee: "100.00",
      discount: "0.00",
      sourceQuote: {
        quoteId: quote.quoteId,
        supplierId: source.supplierId,
        versionNo: 1,
        deliveryTerms: "Quote terms: deliver to Bay 2",
        leadTimeDays: 2,
        expectedDeliveryDate: "2026-12-20",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            quotedQty: "6.000",
            unitPrice: "1400.00",
          },
        ],
      },
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          orderedQty: "6",
        },
      ],
    });

    await reviseSupplierQuoteService(people.purchasing_staff, {
      quoteId: quote.quoteId,
      deliveryTerms: "Revised quote terms",
      deliveryFee: "120.00",
      discount: "0.00",
      leadTimeDays: 1,
      expectedDeliveryDate: new Date("2026-12-19"),
      availabilityNote: null,
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          quotedQty: "6",
          unitPrice: "1500",
        },
      ],
    });

    const [unchanged] = await db
      .select()
      .from(purchaseOrderRevisions)
      .where(eq(purchaseOrderRevisions.purchaseOrderId, purchaseOrderId));

    expect(JSON.parse(unchanged.snapshot).sourceQuote).toMatchObject({
      quoteId: quote.quoteId,
      versionNo: 1,
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          unitPrice: "1400.00",
        },
      ],
    });
  });

  it("refuses a source quote from another PR or another supplier", async () => {
    const source = await setupOpenPr();
    const other = await setupOpenPr({ itemCode: "PO-SVC-2" });
    const quote = await createSupplierQuoteService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      supplierId: source.supplierId,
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
          unitPrice: "1400",
        },
      ],
    });

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: other.purchaseRequisitionId,
        supplierId: other.supplierId,
        sourceQuoteId: quote.quoteId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: other.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("does not belong to this purchase request");

    const [otherSupplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Another Quote Supplier" })
      .returning();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: otherSupplier.supplierId,
        sourceQuoteId: quote.quoteId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "6",
            unitPrice: "1400",
          },
        ],
      }),
    ).rejects.toThrow("belongs to another supplier");
  });

  it("refuses a non-positive unit price at the service boundary", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "0",
          },
        ],
      }),
    ).rejects.toThrow("unit price must be above zero");
  });

  it("refuses a discount above the goods total", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "9000.01",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "6",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("discount cannot exceed the goods total");

    expect(await db.select().from(purchaseOrders)).toHaveLength(0);
  });

  it("refuses a quantity above the PR line's remaining quantity", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "11",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("remains to order");

    expect(await db.select().from(purchaseOrders)).toHaveLength(0);
  });

  it("refuses a missing supplier", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: 999999,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("supplier no longer exists");
  });

  it("refuses a PR that is not open", async () => {
    const source = await setupOpenPr({ status: "covered" });

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("Only an open purchase request");
  });

  it("refuses duplicate PR lines even if called outside the form DTO", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1500",
          },
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1600",
          },
        ],
      }),
    ).rejects.toThrow("may appear only once");
  });

  it("blocks another role and audits the refusal", async () => {
    const source = await setupOpenPr();

    await expect(
      createPurchaseOrderService(people.requester, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            orderedQty: "1",
            unitPrice: "1500",
          },
        ],
      }),
    ).rejects.toThrow("Only Purchasing Staff");

    const audits = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "blocked:purchase_order.create")));
    expect(audits).toHaveLength(1);
    expect(audits[0].actorUserId).toBe(people.requester.userId);
  });
});
