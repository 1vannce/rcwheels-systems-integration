import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  purchaseOrderLines,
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

import {
  findLatestQuotePerSupplier,
  findQuotesForPr,
} from "../repositories/supplier-quote.repository";
import { findPurchaseRequisitionLinesForOrder } from "../repositories/purchase-requisition.repository";
import type { CreateSupplierQuoteDto } from "../schemas/supplier-quote.dto";
import {
  createSupplierQuoteService,
  reviseSupplierQuoteService,
} from "./supplier-quote.service";

type PrStatus = "open" | "covered" | "cancelled";

describeWithDatabase("supplier quote service", () => {
  let people: Record<AppRole, AppUser>;
  let itemSequence = 0;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function setupPr(options: { status?: PrStatus } = {}) {
    itemSequence += 1;
    const itemId = await createItem(`QUOTE-ITEM-${itemSequence}`, "0");
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Quote Supplier" })
      .returning();
    const [purchaseRequisition] = await db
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
        purchaseRequisitionId: purchaseRequisition.purchaseRequisitionId,
        itemId,
        requestedQty: "10",
      })
      .returning();

    return { supplier, purchaseRequisition, line, itemId };
  }

  function quoteInput(
    source: Awaited<ReturnType<typeof setupPr>>,
    overrides: Partial<CreateSupplierQuoteDto> = {},
  ): CreateSupplierQuoteDto {
    return {
      purchaseRequisitionId: source.purchaseRequisition.purchaseRequisitionId,
      supplierId: source.supplier.supplierId,
      deliveryTerms: "Deliver to Bay 2",
      deliveryFee: "150.00",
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
      ...overrides,
    };
  }

  it("records version 1 with its lines, fee, terms, and audit entry", async () => {
    const source = await setupPr();

    const result = await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source, { discount: "250.00" }),
    );

    expect(result.versionNo).toBe(1);

    const quotes = await findQuotesForPr(
      db,
      source.purchaseRequisition.purchaseRequisitionId,
    );

    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toMatchObject({
      quoteId: result.quoteId,
      supplierId: source.supplier.supplierId,
      supplierName: "Quote Supplier",
      versionNo: 1,
      deliveryTerms: "Deliver to Bay 2",
      deliveryFee: "150.00",
      discount: "250.00",
      leadTimeDays: 5,
      expectedDeliveryDate: new Date("2026-12-20"),
      availabilityNote: null,
      recordedBy: people.purchasing_staff.userId,
      recordedByName: "Test purchasing_staff",
    });
    expect(quotes[0].lines).toHaveLength(1);
    expect(quotes[0].lines[0]).toMatchObject({
      purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
      quotedQty: "10.000",
      unitPrice: "1500.00",
      itemCode: `QUOTE-ITEM-${itemSequence}`,
    });

    const audits = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "supplier_quote.create"));

    expect(audits).toHaveLength(1);
    expect(JSON.parse(audits[0].changeDetails ?? "{}")).toMatchObject({
      purchaseRequisitionId: source.purchaseRequisition.purchaseRequisitionId,
      supplierId: source.supplier.supplierId,
      versionNo: 1,
      deliveryFee: "150.00",
      discount: "250.00",
      lineCount: 1,
    });
  });

  it("appends versions per supplier and starts a new supplier at version 1", async () => {
    const source = await setupPr();
    const [otherSupplier] = await db
      .insert(suppliers)
      .values({ supplierName: "Other Quote Supplier" })
      .returning();

    await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source),
    );
    const second = await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source, { deliveryFee: "200.00" }),
    );
    const other = await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source, {
        supplierId: otherSupplier.supplierId,
        deliveryFee: "0.00",
        discount: "0.00",
      }),
    );

    expect(second.versionNo).toBe(2);
    expect(other.versionNo).toBe(1);

    const quotes = await findQuotesForPr(
      db,
      source.purchaseRequisition.purchaseRequisitionId,
    );
    expect(quotes).toHaveLength(3);

    const latest = await findLatestQuotePerSupplier(
      db,
      source.purchaseRequisition.purchaseRequisitionId,
    );
    expect(latest).toHaveLength(2);
    expect(
      latest.find((quote) => quote.supplierId === source.supplier.supplierId)
        ?.versionNo,
    ).toBe(2);
  });

  it("revises a stored quote into a new version for the same PR and supplier", async () => {
    const source = await setupPr();
    const first = await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source),
    );

    const revised = await reviseSupplierQuoteService(
      people.purchasing_staff,
      {
        quoteId: first.quoteId,
        deliveryTerms: "Deliver to Bay 4",
        deliveryFee: "200.00",
        discount: "0.00",
        leadTimeDays: 3,
        expectedDeliveryDate: new Date("2026-12-18"),
        availabilityNote: "Partial stock",
        lines: [
          {
            purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
            quotedQty: "8",
            unitPrice: "1400.00",
          },
        ],
      },
    );

    expect(revised.versionNo).toBe(2);
    expect(revised.purchaseRequisitionId).toBe(
      source.purchaseRequisition.purchaseRequisitionId,
    );

    const quotes = await findQuotesForPr(
      db,
      source.purchaseRequisition.purchaseRequisitionId,
    );
    expect(quotes).toHaveLength(2);
    expect(quotes.map((quote) => quote.versionNo)).toEqual([2, 1]);
    expect(quotes[0]).toMatchObject({
      supplierId: source.supplier.supplierId,
      deliveryFee: "200.00",
      discount: "0.00",
      deliveryTerms: "Deliver to Bay 4",
    });
    expect(quotes[1]).toMatchObject({
      quoteId: first.quoteId,
      versionNo: 1,
      deliveryFee: "150.00",
      discount: "0.00",
    });

    const audits = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "supplier_quote.revise"));

    expect(audits).toHaveLength(1);
    expect(JSON.parse(audits[0].changeDetails ?? "{}")).toMatchObject({
      previousQuoteId: first.quoteId,
      versionNo: 2,
      lineCount: 1,
    });
  });

  it("blocks a role other than purchasing staff and audits the refusal", async () => {
    const source = await setupPr();

    await expect(
      createSupplierQuoteService(
        people.accounting_associate,
        quoteInput(source),
      ),
    ).rejects.toThrow("Only Purchasing Staff");

    const blocked = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "blocked:supplier_quote.create"));

    expect(blocked).toHaveLength(1);
  });

  it("refuses a purchase request that is no longer open", async () => {
    for (const status of ["covered", "cancelled"] as const) {
      const source = await setupPr({ status });

      await expect(
        createSupplierQuoteService(
          people.purchasing_staff,
          quoteInput(source),
        ),
      ).rejects.toThrow("Only an open purchase request");

      const quotes = await findQuotesForPr(
        db,
        source.purchaseRequisition.purchaseRequisitionId,
      );
      expect(quotes).toHaveLength(0);
    }
  });

  it("refuses a line from another purchase request", async () => {
    const first = await setupPr();
    const second = await setupPr();

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(first, {
          lines: [
            {
              purchaseRequisitionLineId: second.line.purchaseRequisitionLineId,
              quotedQty: "1",
              unitPrice: "10.00",
            },
          ],
        }),
      ),
    ).rejects.toThrow("do not belong to this purchase request");
  });

  it("refuses a missing supplier and a missing purchase request", async () => {
    const source = await setupPr();

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(source, { supplierId: 999999 }),
      ),
    ).rejects.toThrow("supplier no longer exists");

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(source, { purchaseRequisitionId: 999999 }),
      ),
    ).rejects.toThrow("purchase request no longer exists");
  });

  it("refuses non-positive quantities, prices, and delivery fees at the service boundary", async () => {
    const source = await setupPr();

    for (const line of [
      {
        purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
        quotedQty: "0",
        unitPrice: "10.00",
      },
      {
        purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
        quotedQty: "1",
        unitPrice: "0.00",
      },
      {
        purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
        quotedQty: "not-a-quantity",
        unitPrice: "10.00",
      },
    ]) {
      await expect(
        createSupplierQuoteService(
          people.purchasing_staff,
          quoteInput(source, { lines: [line] }),
        ),
      ).rejects.toThrow(/above zero|valid/);
    }

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(source, { deliveryFee: "-1.00" }),
      ),
    ).rejects.toThrow("cannot be negative");
  });

  it("refuses a discount above the quoted goods total", async () => {
    const source = await setupPr();

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(source, { discount: "15000.01" }),
      ),
    ).rejects.toThrow("discount cannot exceed the goods total");
  });

  it("refuses a duplicate line id at the service boundary", async () => {
    const source = await setupPr();
    const line = {
      purchaseRequisitionLineId: source.line.purchaseRequisitionLineId,
      quotedQty: "1",
      unitPrice: "10.00",
    };

    await expect(
      createSupplierQuoteService(
        people.purchasing_staff,
        quoteInput(source, { lines: [line, line] }),
      ),
    ).rejects.toThrow("only once");
  });

  it("does not allocate PR quantity, change the PR status, or create a PO", async () => {
    const source = await setupPr();

    await createSupplierQuoteService(
      people.purchasing_staff,
      quoteInput(source),
    );

    const [header] = await db
      .select()
      .from(purchaseRequisitions)
      .where(
        eq(
          purchaseRequisitions.purchaseRequisitionId,
          source.purchaseRequisition.purchaseRequisitionId,
        ),
      );
    expect(header.status).toBe("open");

    const lines = await findPurchaseRequisitionLinesForOrder(
      db,
      source.purchaseRequisition.purchaseRequisitionId,
    );
    expect(lines[0]).toMatchObject({
      requestedQty: "10.000",
      allocatedQty: "0.000",
      remainingQty: "10.000",
    });

    expect(await db.select().from(purchaseOrders)).toHaveLength(0);
    expect(await db.select().from(purchaseOrderLines)).toHaveLength(0);
  });
});
