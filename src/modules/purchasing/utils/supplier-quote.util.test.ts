import { describe, expect, it } from "vitest";

import {
  findLowestFullCoverageQuoteIds,
  groupLatestQuotes,
  linePriceDeltaCents,
  quoteGrandTotalCents,
  quoteTotalCents,
} from "./supplier-quote.util";

describe("supplier quote helpers", () => {
  it("totals lines in cents with per-line rounding", () => {
    expect(
      quoteTotalCents([
        { quotedQty: "2", unitPrice: "1500.00" },
        { quotedQty: "0.5", unitPrice: "99.99" },
      ]),
    ).toBe(305000);
    expect(quoteTotalCents([])).toBe(0);
  });

  it("rejects a line with malformed numbers", () => {
    expect(() =>
      quoteTotalCents([{ quotedQty: "not-a-number", unitPrice: "10" }]),
    ).toThrow();
  });

  it("adds the delivery fee and subtracts the discount", () => {
    const lines = [{ quotedQty: "2", unitPrice: "1500.00" }];

    expect(quoteGrandTotalCents(lines, "150.00")).toBe(315000);
    expect(quoteGrandTotalCents(lines, "0.00")).toBe(300000);
    expect(quoteGrandTotalCents(lines, "150.00", "100.00")).toBe(305000);
  });

  it("finds the lowest total among full-coverage quotes only", () => {
    const requirements = [
      { purchaseRequisitionLineId: 1, remainingQty: "2" },
      { purchaseRequisitionLineId: 2, remainingQty: "1" },
    ];
    const quoteLine = (
      purchaseRequisitionLineId: number,
      quotedQty: string,
      unitPrice: string,
    ) => ({ purchaseRequisitionLineId, quotedQty, unitPrice });
    const quotes = [
      {
        quoteId: 10,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [quoteLine(1, "2", "100"), quoteLine(2, "1", "50")],
      },
      {
        quoteId: 11,
        deliveryFee: "0.00",
        discount: "40.00",
        lines: [quoteLine(1, "2", "100"), quoteLine(2, "1", "60")],
      },
      {
        quoteId: 12,
        deliveryFee: "0.00",
        discount: "0.00",
        lines: [quoteLine(1, "2", "90")],
      },
    ];

    expect(findLowestFullCoverageQuoteIds(quotes, requirements)).toEqual([11]);
  });

  it("ignores a PR line that is already fully covered", () => {
    expect(
      findLowestFullCoverageQuoteIds(
        [
          {
            quoteId: 1,
            deliveryFee: "0",
            discount: "0",
            lines: [{ purchaseRequisitionLineId: 1, quotedQty: "2", unitPrice: "10" }],
          },
        ],
        [
          { purchaseRequisitionLineId: 1, remainingQty: "2" },
          { purchaseRequisitionLineId: 2, remainingQty: "0" },
        ],
      ),
    ).toEqual([1]);
  });

  it("returns every tied lowest quote and no partial or short quote", () => {
    const requirements = [{ purchaseRequisitionLineId: 1, remainingQty: "2" }];
    const quoteLine = (quotedQty: string, unitPrice: string) => ({
      purchaseRequisitionLineId: 1,
      quotedQty,
      unitPrice,
    });

    expect(
      findLowestFullCoverageQuoteIds(
        [
          { quoteId: 2, deliveryFee: "0", discount: "0", lines: [quoteLine("2", "10")] },
          { quoteId: 1, deliveryFee: "0", discount: "0", lines: [quoteLine("2", "10")] },
        ],
        requirements,
      ),
    ).toEqual([1, 2]);

    expect(
      findLowestFullCoverageQuoteIds(
        [
          { quoteId: 1, deliveryFee: "0", discount: "0", lines: [quoteLine("1", "10")] },
          { quoteId: 2, deliveryFee: "0", discount: "0", lines: [] },
        ],
        requirements,
      ),
    ).toEqual([]);
  });

  it("reports the ordered price against the quoted price", () => {
    expect(linePriceDeltaCents("1500.00", "1499.50")).toBe(50);
    expect(linePriceDeltaCents("1400.00", "1499.50")).toBe(-9950);
    expect(linePriceDeltaCents("1500.00", "1500.00")).toBe(0);
  });

  it("keeps the latest version per supplier and sorts by name", () => {
    const quotes = [
      { supplierId: 2, supplierName: "Zulu Tire", versionNo: 1 },
      { supplierId: 1, supplierName: "Alpha Parts", versionNo: 1 },
      { supplierId: 2, supplierName: "Zulu Tire", versionNo: 3 },
      { supplierId: 1, supplierName: "Alpha Parts", versionNo: 2 },
      { supplierId: 2, supplierName: "Zulu Tire", versionNo: 2 },
    ];

    expect(groupLatestQuotes(quotes)).toEqual([
      { supplierId: 1, supplierName: "Alpha Parts", versionNo: 2 },
      { supplierId: 2, supplierName: "Zulu Tire", versionNo: 3 },
    ]);
  });

  it("does not mutate the input array", () => {
    const quotes = [
      { supplierId: 1, supplierName: "Alpha Parts", versionNo: 1 },
      { supplierId: 2, supplierName: "Zulu Tire", versionNo: 1 },
      { supplierId: 1, supplierName: "Alpha Parts", versionNo: 2 },
    ];
    const snapshot = [...quotes];

    groupLatestQuotes(quotes);

    expect(quotes).toEqual(snapshot);
  });
});
