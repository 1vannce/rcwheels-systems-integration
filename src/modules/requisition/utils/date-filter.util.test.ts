import { describe, expect, it } from "vitest";

import {
  startOfManilaDay,
  startOfNextManilaDay,
} from "./date-filter.util";

describe("Manila date filter boundaries", () => {
  it("starts at midnight in Manila regardless of the browser timezone", () => {
    expect(startOfManilaDay("2026-12-09").toISOString()).toBe(
      "2026-12-08T16:00:00.000Z",
    );
  });

  it("uses the following Manila midnight as an exclusive end boundary", () => {
    expect(startOfNextManilaDay("2026-12-09").toISOString()).toBe(
      "2026-12-09T16:00:00.000Z",
    );
  });

  it("handles month and year boundaries", () => {
    expect(startOfNextManilaDay("2026-12-31").toISOString()).toBe(
      "2026-12-31T16:00:00.000Z",
    );
  });
});
