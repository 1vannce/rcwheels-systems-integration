import { expect, it } from "vitest";

import type {
  PurchaseOrderSnapshotLine,
  SupplierDto,
  SupplierQuoteDto,
} from "../types/purchasing.dto";
import {
  buildPurchaseOrderSnapshot,
  buildSourceQuoteSnapshot,
  serializePurchaseOrderSnapshot,
  tryParsePurchaseOrderSnapshot,
} from "./purchase-order-snapshot.util";

const supplier: SupplierDto = {
  supplierId: 4,
  supplierName: "Sugbo Tire Trading",
  contactPerson: "Elena Ramos",
  contactDetails: "elena@sugbotire.test",
  address: "Mandaue City, Cebu",
};

function line(
  purchaseRequisitionLineId: number,
  orderedQty = "2",
): PurchaseOrderSnapshotLine {
  return {
    purchaseRequisitionLineId,
    itemId: purchaseRequisitionLineId + 100,
    itemCode: `ITEM-${purchaseRequisitionLineId}`,
    itemName: `Item ${purchaseRequisitionLineId}`,
    unit: "pc",
    orderedQty,
    unitPrice: "1500.00",
  };
}

const quote: SupplierQuoteDto = {
  quoteId: 7,
  purchaseRequisitionId: 3,
  supplierId: supplier.supplierId,
  supplierName: supplier.supplierName,
  versionNo: 2,
  deliveryTerms: "Deliver to Bay 2",
  deliveryFee: "150.00",
  discount: "0.00",
  leadTimeDays: 5,
  expectedDeliveryDate: new Date("2026-12-20"),
  availabilityNote: null,
  recordedBy: 1,
  recordedByName: "Test purchasing_staff",
  recordedAt: new Date("2026-12-01T00:00:00.000Z"),
  lines: [
    {
      quoteLineId: 1,
      quoteId: 7,
      purchaseRequisitionLineId: 10,
      itemId: 110,
      itemCode: "ITEM-10",
      itemName: "Item 10",
      unit: "pc",
      requestedQty: "2.000",
      quotedQty: "2.000",
      unitPrice: "1500.00",
    },
  ],
};

it("stores the supplier, terms, and lines", () => {
  const snapshot = buildPurchaseOrderSnapshot({
    supplier,
    deliveryTerms: null,
    lines: [line(10)],
  });

  expect(snapshot).toEqual({
    supplier,
    deliveryTerms: null,
    deliveryFee: "0.00",
    discount: "0.00",
    sourceQuote: null,
    lines: [
      {
        purchaseRequisitionLineId: 10,
        itemId: 110,
        itemCode: "ITEM-10",
        itemName: "Item 10",
        unit: "pc",
        orderedQty: "2",
        unitPrice: "1500.00",
      },
    ],
  });
});

it("stores the delivery fee and discount when provided", () => {
  const snapshot = buildPurchaseOrderSnapshot({
    supplier,
    deliveryTerms: null,
    deliveryFee: "250.00",
    discount: "50.00",
    lines: [line(10)],
  });

  expect(snapshot.deliveryFee).toBe("250.00");
  expect(snapshot.discount).toBe("50.00");
});

it("reads snapshots written before fees and discounts as zero", () => {
  const parsed = tryParsePurchaseOrderSnapshot(
    JSON.stringify({
      supplier,
      deliveryTerms: null,
      lines: [line(10)],
    }),
  );

  expect(parsed?.deliveryFee).toBe("0.00");
  expect(parsed?.discount).toBe("0.00");
  expect(parsed?.sourceQuote).toBeNull();
});

it("freezes the source quote header and line prices into the snapshot", () => {
  const snapshot = buildPurchaseOrderSnapshot({
    supplier,
    deliveryTerms: "Deliver to Bay 2",
    deliveryFee: "150.00",
    discount: "0.00",
    sourceQuote: buildSourceQuoteSnapshot(quote),
    lines: [line(10)],
  });

  expect(snapshot.sourceQuote).toEqual({
    quoteId: 7,
    supplierId: supplier.supplierId,
    versionNo: 2,
    deliveryTerms: "Deliver to Bay 2",
    leadTimeDays: 5,
    expectedDeliveryDate: "2026-12-20",
    lines: [
      {
        purchaseRequisitionLineId: 10,
        quotedQty: "2.000",
        unitPrice: "1500.00",
      },
    ],
  });
});

it("returns null for a source quote with an invalid line", () => {
  const snapshot = JSON.parse(
    serializePurchaseOrderSnapshot({
      supplier,
      deliveryTerms: null,
      sourceQuote: buildSourceQuoteSnapshot(quote),
      lines: [line(10)],
    }),
  ) as { sourceQuote: { lines: { quotedQty: string }[] } };

  snapshot.sourceQuote.lines[0].quotedQty = "not-a-quantity";

  expect(tryParsePurchaseOrderSnapshot(JSON.stringify(snapshot))).toBeNull();
});

it("sorts lines by purchase request line for a deterministic snapshot", () => {
  const first = serializePurchaseOrderSnapshot({
    supplier,
    deliveryTerms: "Deliver to Bay 2",
    lines: [line(12), line(10), line(11)],
  });
  const second = serializePurchaseOrderSnapshot({
    supplier,
    deliveryTerms: "Deliver to Bay 2",
    lines: [line(11), line(12), line(10)],
  });

  expect(first).toBe(second);
  expect((JSON.parse(first) as { lines: { purchaseRequisitionLineId: number }[] }).lines.map(
    (entry) => entry.purchaseRequisitionLineId,
  )).toEqual([10, 11, 12]);
});

it("does not mutate the caller's line array", () => {
  const lines = [line(12), line(10)];

  buildPurchaseOrderSnapshot({ supplier, deliveryTerms: null, lines });

  expect(lines.map((entry) => entry.purchaseRequisitionLineId)).toEqual([12, 10]);
});

it("parses a stored snapshot", () => {
  const snapshot = serializePurchaseOrderSnapshot({
    supplier,
    deliveryTerms: null,
    lines: [line(10)],
  });

  expect(tryParsePurchaseOrderSnapshot(snapshot)).toEqual(
    JSON.parse(snapshot) as unknown,
  );
});

it("returns null for malformed JSON", () => {
  expect(tryParsePurchaseOrderSnapshot("{not json")).toBeNull();
});

it("returns null for JSON with an unexpected shape", () => {
  expect(tryParsePurchaseOrderSnapshot(JSON.stringify({ lines: [] }))).toBeNull();
  expect(
    tryParsePurchaseOrderSnapshot(
      JSON.stringify({ supplier: { supplierId: 4 }, deliveryTerms: null, lines: [] }),
    ),
  ).toBeNull();
});

it("returns null for a snapshot with an invalid discount", () => {
  expect(
    tryParsePurchaseOrderSnapshot(
      JSON.stringify({
        supplier,
        deliveryTerms: null,
        discount: "not-a-discount",
        lines: [line(10)],
      }),
    ),
  ).toBeNull();
});

it("returns null for snapshots with invalid quantities or prices", () => {
  expect(
    tryParsePurchaseOrderSnapshot(
      JSON.stringify({
        supplier,
        deliveryTerms: null,
        lines: [{ ...line(10), orderedQty: "not-a-quantity" }],
      }),
    ),
  ).toBeNull();
  expect(
    tryParsePurchaseOrderSnapshot(
      JSON.stringify({
        supplier,
        deliveryTerms: null,
        lines: [{ ...line(10), unitPrice: "1.001" }],
      }),
    ),
  ).toBeNull();
});
