import { describe, expect, it } from "vitest";

import { formatArNumber } from "./ar-number.util";

describe("formatArNumber", () => {
  it("pads an AR id to four digits", () => {
    expect(formatArNumber(1)).toBe("AR-0001");
    expect(formatArNumber(42)).toBe("AR-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatArNumber(12345)).toBe("AR-12345");
  });
});
