import { describe, expect, it } from "vitest";

import { buildTableHref, parseTableParams, type TableParamsConfig } from "./table-params";

const config: TableParamsConfig<"occurredAt" | "reference", "type" | "q" | "from"> = {
  sortKeys: ["occurredAt", "reference"],
  filters: {
    type: ["requisition", "purchase_order"],
    q: "text",
    from: "date",
  },
};

describe("parseTableParams", () => {
  it("uses safe defaults when the URL has no params", () => {
    expect(parseTableParams({}, config)).toEqual({
      page: 1,
      pageSize: 25,
      sort: "occurredAt",
      dir: "desc",
      filters: {},
    });
  });

  it("reads valid params", () => {
    const params = parseTableParams(
      {
        page: "3",
        sort: "reference",
        dir: "asc",
        type: "purchase_order",
        q: " PO-0011 ",
        from: "2026-12-01",
      },
      config,
    );

    expect(params).toEqual({
      page: 3,
      pageSize: 25,
      sort: "reference",
      dir: "asc",
      filters: { type: "purchase_order", q: "PO-0011", from: "2026-12-01" },
    });
  });

  it.each(["0", "-2", "1.5", "abc", "", "99999999999999999999", "1e3", "0x2", "0b11"])(
    "falls back to page 1 for %j",
    (page) => {
      expect(parseTableParams({ page }, config).page).toBe(1);
    },
  );

  it("ignores a sort key or direction that is not allowed", () => {
    const params = parseTableParams({ sort: "password", dir: "sideways" }, config);

    expect(params.sort).toBe("occurredAt");
    expect(params.dir).toBe("desc");
  });

  it("drops filters with unknown values, bad dates, or unknown keys", () => {
    const params = parseTableParams(
      { type: "secret_table", from: "2026-02-30", role: "system_administrator", q: "   " },
      config,
    );

    expect(params.filters).toEqual({});
  });

  it("takes the first value when a param repeats", () => {
    const params = parseTableParams(
      { page: ["2", "5"], type: ["requisition", "purchase_order"] },
      config,
    );

    expect(params.page).toBe(2);
    expect(params.filters.type).toBe("requisition");
  });

  it("caps free text at 100 characters", () => {
    const params = parseTableParams({ q: "x".repeat(150) }, config);

    expect(params.filters.q).toHaveLength(100);
  });

  it("uses the screen's own page size and default direction", () => {
    const params = parseTableParams({}, { ...config, pageSize: 10, defaultDir: "asc" });

    expect(params.pageSize).toBe(10);
    expect(params.dir).toBe("asc");
  });
});

describe("buildTableHref", () => {
  it("rebuilds the URL with only the params that have a value", () => {
    expect(
      buildTableHref("/forms", { type: "requisition", q: "", from: undefined, to: null, page: 2 }),
    ).toBe("/forms?type=requisition&page=2");
  });

  it("returns the bare path when no param has a value", () => {
    expect(buildTableHref("/forms", { q: "" })).toBe("/forms");
  });

  it("encodes search text", () => {
    expect(buildTableHref("/forms", { q: "RF & PO" })).toBe("/forms?q=RF+%26+PO");
  });

  it("appends to a path that already has a query", () => {
    expect(buildTableHref("/forms?tab=x", { q: "po" })).toBe("/forms?tab=x&q=po");
  });

  it("round-trips through parseTableParams", () => {
    const href = buildTableHref("/forms", {
      type: "purchase_order",
      sort: "reference",
      dir: "asc",
      page: 4,
    });
    const search = Object.fromEntries(new URL(href, "http://localhost").searchParams);

    expect(parseTableParams(search, config)).toMatchObject({
      page: 4,
      sort: "reference",
      dir: "asc",
      filters: { type: "purchase_order" },
    });
  });
});
