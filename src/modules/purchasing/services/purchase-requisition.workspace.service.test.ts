import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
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
import { createItem } from "@/test/stock-fixtures";

import { getPurchaseRequisitionWorkspaceService } from "./purchase-requisition.lists.service";
import { createSupplierQuoteService } from "./supplier-quote.service";

describeWithDatabase("purchase requisition quote workspace", () => {
  let people: Record<AppRole, AppUser>;
  let itemSequence = 0;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function setupPr(status: "open" | "covered" | "cancelled" = "open") {
    itemSequence += 1;
    const itemId = await createItem(`WORKSPACE-ITEM-${itemSequence}`, "0");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Workspace Supplier" })
      .returning();
    const [purchaseRequisition] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
        status,
      })
      .returning();
    const [line] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: purchaseRequisition.purchaseRequisitionId,
        itemId,
        requestedQty: "10",
      })
      .returning();

    return { supplier, purchaseRequisition, line };
  }

  async function addQuote(
    source: Awaited<ReturnType<typeof setupPr>>,
    supplierId = source.supplier.supplierId,
    deliveryFee = "0.00",
  ) {
    return createSupplierQuoteService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisition.purchaseRequisitionId,
      supplierId,
      deliveryTerms: "Deliver to Bay 2",
      deliveryFee,
      discount: "0.00",
      leadTimeDays: 5,
      expectedDeliveryDate: new Date("2026-12-20"),
      availabilityNote: null,
      lines: [
        {
          purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
          quotedQty: "10",
          unitPrice: "1500.00",
        },
      ],
    });
  }

  it("returns the PR, latest quotes per supplier, metrics, and manage flag", async () => {
    const source = await setupPr();
    const [secondSupplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Second Workspace Supplier" })
      .returning();
    await addQuote(source);
    await addQuote(source, secondSupplier.supplierId, "250.00");
    await addQuote(source, source.supplier.supplierId, "100.00");

    const workspace = await getPurchaseRequisitionWorkspaceService(
      people.purchasing_staff,
      source.purchaseRequisition.purchaseRequisitionId,
    );

    expect(workspace).not.toBeNull();
    expect(workspace?.purchaseRequisition.purchaseRequisitionId).toBe(
      source.purchaseRequisition.purchaseRequisitionId,
    );
    expect(workspace?.purchaseRequisition.status).toBe("open");
    expect(workspace?.quotes).toHaveLength(2);
    expect(
      workspace?.quotes.find(
        (quote) => quote.supplierId === source.supplier.supplierId,
      ),
    ).toMatchObject({ versionNo: 2, deliveryFee: "100.00" });
    expect(workspace?.suppliers.length).toBeGreaterThanOrEqual(2);
    expect(workspace?.canManageQuotes).toBe(true);
  });

  it("returns null for roles without the purchasing workspace", async () => {
    const source = await setupPr();

    await expect(
      getPurchaseRequisitionWorkspaceService(
        people.accounting_associate,
        source.purchaseRequisition.purchaseRequisitionId,
      ),
    ).resolves.toBeNull();
    await expect(
      getPurchaseRequisitionWorkspaceService(
        people.inventory_custodian,
        source.purchaseRequisition.purchaseRequisitionId,
      ),
    ).resolves.toBeNull();
  });

  it("lets the system administrator read but not manage quotes", async () => {
    const source = await setupPr();
    await addQuote(source);

    const workspace = await getPurchaseRequisitionWorkspaceService(
      people.system_administrator,
      source.purchaseRequisition.purchaseRequisitionId,
    );

    expect(workspace).not.toBeNull();
    expect(workspace?.canManageQuotes).toBe(false);
  });

  it("links a quote to the PO version prepared from it", async () => {
    const source = await setupPr();
    const quote = await addQuote(source);
    const [purchaseOrder] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: source.supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
      })
      .returning();

    await db.insert(purchaseOrderRevisions).values({
      purchaseOrderId: purchaseOrder.purchaseOrderId,
      versionNo: 1,
      changedBy: people.purchasing_staff.userId,
      snapshot: "{}",
      sourceQuoteId: quote.quoteId,
    });

    const workspace = await getPurchaseRequisitionWorkspaceService(
      people.purchasing_staff,
      source.purchaseRequisition.purchaseRequisitionId,
    );

    expect(workspace?.quoteUsage).toEqual([
      {
        quoteId: quote.quoteId,
        supplierId: source.supplier.supplierId,
        quoteVersionNo: 1,
        purchaseOrderId: purchaseOrder.purchaseOrderId,
        versionNo: 1,
        status: "pending_approval",
      },
    ]);
  });

  it("returns null for a missing PR and disables quotes once the PR is covered", async () => {
    await expect(
      getPurchaseRequisitionWorkspaceService(people.purchasing_staff, 999999),
    ).resolves.toBeNull();

    const source = await setupPr();
    await addQuote(source);
    await db
      .update(purchaseRequisitions)
      .set({ status: "covered" })
      .where(
        eq(
          purchaseRequisitions.purchaseRequisitionId,
          source.purchaseRequisition.purchaseRequisitionId,
        ),
      );

    const workspace = await getPurchaseRequisitionWorkspaceService(
      people.purchasing_staff,
      source.purchaseRequisition.purchaseRequisitionId,
    );

    expect(workspace).not.toBeNull();
    expect(workspace?.purchaseRequisition.status).toBe("covered");
    expect(workspace?.canManageQuotes).toBe(false);
    expect(workspace?.quotes).toHaveLength(1);
  });
});
