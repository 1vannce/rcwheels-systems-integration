import { describe, expect, it } from "vitest";

import { formatReturnNumber } from "./return-number.util";

describe("formatReturnNumber", () => {
  it("pads a return id to four digits", () => {
    expect(formatReturnNumber(1)).toBe("RT-0001");
    expect(formatReturnNumber(42)).toBe("RT-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatReturnNumber(12345)).toBe("RT-12345");
  });
});
