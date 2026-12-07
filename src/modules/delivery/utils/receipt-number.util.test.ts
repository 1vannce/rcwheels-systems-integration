import { describe, expect, it } from "vitest";

import { formatSupplierReceiptNumber } from "./receipt-number.util";

describe("formatSupplierReceiptNumber", () => {
  it("pads a receipt id to four digits", () => {
    expect(formatSupplierReceiptNumber(1)).toBe("SR-0001");
    expect(formatSupplierReceiptNumber(42)).toBe("SR-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatSupplierReceiptNumber(12345)).toBe("SR-12345");
  });
});
