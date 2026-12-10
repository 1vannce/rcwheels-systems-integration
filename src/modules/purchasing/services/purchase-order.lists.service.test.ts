import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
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

import {
  insertPurchaseOrder,
  insertPurchaseOrderLines,
} from "../repositories/purchase-order.repository";
import {
  getPurchaseOrderFormContextService,
  listOpenPurchaseOrdersService,
  listPendingPurchaseOrdersService,
  listPurchaseOrdersService,
} from "./purchase-order.lists.service";
import { createSupplierQuoteService } from "./supplier-quote.service";

describeWithDatabase("purchase order list services", () => {
  let people: Record<AppRole, AppUser>;
  let itemSequence = 0;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
    itemSequence = 0;
  });

  afterAll(closeDatabase);

  async function setupOpenPr(options: { status?: "open" | "covered" } = {}) {
    itemSequence += 1;
    const itemId = await createItem(`PO-LIST-${itemSequence}`, "0");
    const request = await createRequisitionLine(people.requester.userId, itemId, "10");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Sugbo Tire Trading" })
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
        requestedQty: "10",
      })
      .returning();

    return {
      supplierId: supplier.supplierId,
      purchaseRequisitionId: pr.purchaseRequisitionId,
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
    };
  }

  async function createDraft(
    source: Awaited<ReturnType<typeof setupOpenPr>>,
    orderedQty = "4",
  ) {
    const purchaseOrderId = await insertPurchaseOrder(db, {
      supplierId: source.supplierId,
      preparedBy: people.purchasing_staff.userId,
      deliveryTerms: null,
    });
    await insertPurchaseOrderLines(db, purchaseOrderId, [
      {
        purchaseRequisitionLineId: source.purchaseRequisitionLineId,
        orderedQty,
        unitPrice: "1500",
      },
    ]);

    return purchaseOrderId;
  }

  it("builds the PO form context from an open PR", async () => {
    const source = await setupOpenPr();
    await createDraft(source);

    const context = await getPurchaseOrderFormContextService(
      people.purchasing_staff,
      source.purchaseRequisitionId,
    );

    expect(context).not.toBeNull();
    expect(context?.purchaseRequisition).toMatchObject({
      purchaseRequisitionId: source.purchaseRequisitionId,
      requestedByName: people.inventory_custodian.fullName,
      status: "open",
    });
    expect(context?.lines).toHaveLength(1);
    expect(context?.lines[0]).toMatchObject({
      requestedQty: "10.000",
      allocatedQty: "4.000",
      remainingQty: "6.000",
    });
    expect(context?.suppliers).toContainEqual(
      expect.objectContaining({ supplierName: "Sugbo Tire Trading" }),
    );
    expect(context?.quote).toBeNull();
  });

  it("pre-fills from a quote and caps the quantity at remaining demand", async () => {
    const source = await setupOpenPr();
    await createDraft(source);
    const quote = await createSupplierQuoteService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: source.purchaseRequisitionId,
        supplierId: source.supplierId,
        deliveryTerms: "Quote terms: deliver to Bay 2",
        deliveryFee: "150.00",
        discount: "0.00",
        leadTimeDays: 3,
        expectedDeliveryDate: new Date("2026-12-20"),
        availabilityNote: null,
        lines: [
          {
            purchaseRequisitionLineId: source.purchaseRequisitionLineId,
            quotedQty: "8",
            unitPrice: "1200.00",
          },
        ],
      },
    );

    const context = await getPurchaseOrderFormContextService(
      people.purchasing_staff,
      source.purchaseRequisitionId,
      quote.quoteId,
    );

    expect(context).not.toBeNull();
    expect(context?.quote).toMatchObject({
      quoteId: quote.quoteId,
      versionNo: 1,
      supplierId: source.supplierId,
      deliveryTerms: "Quote terms: deliver to Bay 2",
      deliveryFee: "150.00",
      discount: "0.00",
      lines: [
        {
          purchaseRequisitionLineId: source.purchaseRequisitionLineId,
          orderedQty: "6.000",
          unitPrice: "1200.00",
        },
      ],
    });
    expect(context?.lines[0]).toMatchObject({ remainingQty: "6.000" });
  });

  it("does not pre-fill from another PR's quote or a quote with no demand left", async () => {
    const first = await setupOpenPr();
    const second = await setupOpenPr();
    const quote = await createSupplierQuoteService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: first.purchaseRequisitionId,
        supplierId: first.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        leadTimeDays: null,
        expectedDeliveryDate: null,
        availabilityNote: null,
        lines: [
          {
            purchaseRequisitionLineId: first.purchaseRequisitionLineId,
            quotedQty: "10",
            unitPrice: "1500.00",
          },
        ],
      },
    );

    await expect(
      getPurchaseOrderFormContextService(
        people.purchasing_staff,
        second.purchaseRequisitionId,
        quote.quoteId,
      ),
    ).resolves.toBeNull();

    await createDraft(first, "10");
    const fullQuote = await createSupplierQuoteService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: first.purchaseRequisitionId,
        supplierId: first.supplierId,
        deliveryTerms: null,
        deliveryFee: "0.00",
        discount: "0.00",
        leadTimeDays: null,
        expectedDeliveryDate: null,
        availabilityNote: null,
        lines: [
          {
            purchaseRequisitionLineId: first.purchaseRequisitionLineId,
            quotedQty: "10",
            unitPrice: "1500.00",
          },
        ],
      },
    );

    await expect(
      getPurchaseOrderFormContextService(
        people.purchasing_staff,
        first.purchaseRequisitionId,
        fullQuote.quoteId,
      ),
    ).resolves.toBeNull();
  });

  it("does not build context for a closed PR or another role", async () => {
    const source = await setupOpenPr({ status: "covered" });

    await expect(
      getPurchaseOrderFormContextService(
        people.purchasing_staff,
        source.purchaseRequisitionId,
      ),
    ).resolves.toBeNull();

    const openSource = await setupOpenPr();
    await expect(
      getPurchaseOrderFormContextService(
        people.accounting_associate,
        openSource.purchaseRequisitionId,
      ),
    ).resolves.toBeNull();
  });

  it("lists only pending POs for Accounting", async () => {
    const source = await setupOpenPr();
    const pendingId = await createDraft(source);
    const approvedId = await createDraft(source);
    await db
      .update(purchaseOrders)
      .set({ status: "approved" })
      .where(eq(purchaseOrders.purchaseOrderId, approvedId));

    const pending = await listPendingPurchaseOrdersService(people.accounting_associate);
    expect(pending.map((order) => order.purchaseOrderId)).toEqual([pendingId]);

    await expect(
      listPendingPurchaseOrdersService(people.purchasing_staff),
    ).resolves.toEqual([]);
  });

  it("lists only active POs for Purchasing Staff", async () => {
    const source = await setupOpenPr();
    const pendingId = await createDraft(source);
    const cancelledId = await createDraft(source);
    await db
      .update(purchaseOrders)
      .set({ status: "cancelled" })
      .where(eq(purchaseOrders.purchaseOrderId, cancelledId));

    const orders = await listPurchaseOrdersService(people.purchasing_staff);
    expect(orders.map((order) => order.purchaseOrderId)).toEqual([pendingId]);

    await expect(listPurchaseOrdersService(people.requester)).resolves.toEqual([]);
  });

  it("lists open commitments for Accounting, Purchasing, and the administrator", async () => {
    const source = await setupOpenPr();
    const approvedId = await createDraft(source);
    const placedId = await createDraft(source);
    const partiallyReceivedId = await createDraft(source);
    await createDraft(source);
    const closedId = await createDraft(source);
    const cancelledId = await createDraft(source);

    for (const [purchaseOrderId, status] of [
      [approvedId, "approved"],
      [placedId, "placed"],
      [partiallyReceivedId, "partially_received"],
      [closedId, "closed"],
      [cancelledId, "cancelled"],
    ] as const) {
      await db
        .update(purchaseOrders)
        .set({ status })
        .where(eq(purchaseOrders.purchaseOrderId, purchaseOrderId));
    }

    const expected = [partiallyReceivedId, placedId, approvedId];

    for (const actor of [
      people.accounting_associate,
      people.purchasing_staff,
      people.system_administrator,
    ]) {
      const orders = await listOpenPurchaseOrdersService(actor);
      expect(orders.map((order) => order.purchaseOrderId)).toEqual(expected);
    }

    const open = await listOpenPurchaseOrdersService(
      people.accounting_associate,
    );
    expect(open[0].lines[0]).toMatchObject({
      orderedQty: "4.000",
      cancelledQty: "0.000",
      acceptedQty: "0.000",
      outstandingQty: "4.000",
    });

    await expect(listOpenPurchaseOrdersService(people.requester)).resolves.toEqual(
      [],
    );
    await expect(
      listOpenPurchaseOrdersService(people.inventory_custodian),
    ).resolves.toEqual([]);
    await expect(
      listOpenPurchaseOrdersService(people.delivery_operations),
    ).resolves.toEqual([]);
  });
});
