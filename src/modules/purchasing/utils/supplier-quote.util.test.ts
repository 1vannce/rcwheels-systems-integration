import { describe, expect, it } from "vitest";

import {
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

  it("adds the delivery fee to the goods total", () => {
    const lines = [{ quotedQty: "2", unitPrice: "1500.00" }];

    expect(quoteGrandTotalCents(lines, "150.00")).toBe(315000);
    expect(quoteGrandTotalCents(lines, "0.00")).toBe(300000);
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
