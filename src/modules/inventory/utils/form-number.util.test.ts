import { describe, expect, it } from "vitest";

import { formatAdjustmentNumber, formatSalesDeductionNumber } from "./form-number.util";

describe("formatAdjustmentNumber", () => {
  it("pads an adjustment id to four digits", () => {
    expect(formatAdjustmentNumber(1)).toBe("ADJ-0001");
    expect(formatAdjustmentNumber(42)).toBe("ADJ-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatAdjustmentNumber(12345)).toBe("ADJ-12345");
  });
});

describe("formatSalesDeductionNumber", () => {
  it("pads a sales deduction id to four digits", () => {
    expect(formatSalesDeductionNumber(1)).toBe("SD-0001");
    expect(formatSalesDeductionNumber(42)).toBe("SD-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatSalesDeductionNumber(12345)).toBe("SD-12345");
  });
});
