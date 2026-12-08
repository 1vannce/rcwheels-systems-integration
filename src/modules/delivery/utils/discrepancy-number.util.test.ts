import { describe, expect, it } from "vitest";

import { formatRdrNumber, formatSdrNumber } from "./discrepancy-number.util";

describe("formatSdrNumber", () => {
  it("pads an SDR id to four digits", () => {
    expect(formatSdrNumber(1)).toBe("SDR-0001");
    expect(formatSdrNumber(42)).toBe("SDR-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatSdrNumber(12345)).toBe("SDR-12345");
  });
});

describe("formatRdrNumber", () => {
  it("pads an RDR id to four digits", () => {
    expect(formatRdrNumber(1)).toBe("RDR-0001");
    expect(formatRdrNumber(42)).toBe("RDR-0042");
  });

  it("keeps ids longer than four digits", () => {
    expect(formatRdrNumber(12345)).toBe("RDR-12345");
  });
});
