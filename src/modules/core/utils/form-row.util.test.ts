import { describe, expect, it } from "vitest";

import type { FormRow } from "../types/form-row.type";
import { filterFormRows, mergeFormRows, paginateRows, sortFormRows } from "./form-row.util";

function row(overrides: Partial<FormRow> & Pick<FormRow, "key">): FormRow {
  return {
    formType: "requisition",
    reference: "RF-2026-12-0001",
    title: "Brake pads",
    module: "Requisition",
    sourceReference: null,
    sourceHref: null,
    ownerName: "Rosa Requester",
    participantUserIds: [1],
    occurredAt: new Date("2026-12-05T02:00:00Z"),
    statusLabel: "Pending approval",
    statusTone: "waiting",
    quantitySummary: null,
    valueCents: null,
    href: null,
    printHref: null,
    waitingForRoles: [],
    anchorRequisitionId: null,
    anchorPurchaseOrderId: null,
    ...overrides,
  };
}

const requester = { userId: 1, role: "requester" } as const;

describe("mergeFormRows", () => {
  it("dedupes by key and keeps the first copy", () => {
    const fromRequisition = row({ key: "purchase_order:7", title: "From RF" });
    const fromPurchaseOrder = row({ key: "purchase_order:7", title: "From PO" });

    const merged = mergeFormRows([fromRequisition], [fromPurchaseOrder]);

    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe("From RF");
  });

  it("orders newest first, with ties ordered by key", () => {
    const older = row({ key: "requisition:1", occurredAt: new Date("2026-12-01T00:00:00Z") });
    const newer = row({ key: "requisition:2", occurredAt: new Date("2026-12-03T00:00:00Z") });
    const tieA = row({ key: "a:1", occurredAt: new Date("2026-12-02T00:00:00Z") });
    const tieB = row({ key: "b:1", occurredAt: new Date("2026-12-02T00:00:00Z") });

    expect(mergeFormRows([older, tieB], [tieA, newer]).map((r) => r.key)).toEqual([
      "requisition:2",
      "a:1",
      "b:1",
      "requisition:1",
    ]);
  });

  it("orders tied keys by their numbers", () => {
    const at = new Date("2026-12-02T00:00:00Z");
    const rows = [10, 9, 2].map((id) => row({ key: `requisition:${id}`, occurredAt: at }));

    expect(mergeFormRows(rows).map((r) => r.key)).toEqual([
      "requisition:2",
      "requisition:9",
      "requisition:10",
    ]);
  });

  it("does not change the input arrays", () => {
    const group = [row({ key: "requisition:1" }), row({ key: "requisition:1" })];

    mergeFormRows(group);

    expect(group).toHaveLength(2);
  });
});

describe("filterFormRows", () => {
  const rows = [
    row({
      key: "requisition:1",
      reference: "RF-2026-12-0001",
      participantUserIds: [1],
      waitingForRoles: ["requisition_approver"],
      occurredAt: new Date("2026-12-01T17:00:00Z"), // 2 Dec in Manila
    }),
    row({
      key: "purchase_order:11",
      formType: "purchase_order",
      module: "Purchasing",
      reference: "PO-0011",
      title: "Supplier order",
      ownerName: "Paolo Purchasing",
      sourceReference: "RF-2026-12-0001",
      statusLabel: "Placed",
      statusTone: "active",
      participantUserIds: [5],
      waitingForRoles: ["requester"],
      occurredAt: new Date("2026-12-04T03:00:00Z"),
    }),
    row({
      key: "stock_adjustment:3",
      formType: "stock_adjustment",
      module: "Inventory",
      reference: "ADJ-0003",
      statusLabel: "Approved",
      statusTone: "done",
      participantUserIds: [3],
      occurredAt: new Date("2026-12-06T03:00:00Z"),
    }),
  ];

  const keys = (filtered: FormRow[]) => filtered.map((r) => r.key);

  it("returns every row with no filters", () => {
    expect(filterFormRows(rows, {}, requester)).toHaveLength(3);
    expect(filterFormRows(rows, { scope: "all" }, requester)).toHaveLength(3);
  });

  it("filters by type, module, and status tone", () => {
    expect(keys(filterFormRows(rows, { type: "purchase_order" }, requester))).toEqual([
      "purchase_order:11",
    ]);
    expect(keys(filterFormRows(rows, { module: "Inventory" }, requester))).toEqual([
      "stock_adjustment:3",
    ]);
    expect(keys(filterFormRows(rows, { status: "waiting" }, requester))).toEqual(["requisition:1"]);
  });

  it("scope mine keeps rows the viewer submitted, prepared, or receives", () => {
    expect(keys(filterFormRows(rows, { scope: "mine" }, requester))).toEqual(["requisition:1"]);
  });

  it("scope waiting keeps rows waiting on the viewer's role", () => {
    expect(keys(filterFormRows(rows, { scope: "waiting" }, requester))).toEqual([
      "purchase_order:11",
    ]);
    expect(
      keys(filterFormRows(rows, { scope: "waiting" }, { userId: 2, role: "requisition_approver" })),
    ).toEqual(["requisition:1"]);
  });

  it("searches reference, source, owner, and status, ignoring case", () => {
    expect(keys(filterFormRows(rows, { q: "po-0011" }, requester))).toEqual(["purchase_order:11"]);
    expect(keys(filterFormRows(rows, { q: "rf-2026-12-0001" }, requester))).toEqual([
      "requisition:1",
      "purchase_order:11",
    ]);
    expect(keys(filterFormRows(rows, { q: "paolo" }, requester))).toEqual(["purchase_order:11"]);
    expect(keys(filterFormRows(rows, { q: "approved" }, requester))).toEqual([
      "stock_adjustment:3",
    ]);
  });

  it("does not match a query that spans two fields", () => {
    expect(keys(filterFormRows(rows, { q: "0001 brake" }, requester))).toEqual([]);
  });

  it("filters by an inclusive Manila date range", () => {
    expect(keys(filterFormRows(rows, { from: "2026-12-02", to: "2026-12-04" }, requester))).toEqual(
      ["requisition:1", "purchase_order:11"],
    );
    expect(keys(filterFormRows(rows, { to: "2026-12-01" }, requester))).toEqual([]);
    expect(keys(filterFormRows(rows, { from: "2026-12-05" }, requester))).toEqual([
      "stock_adjustment:3",
    ]);
  });

  it("combines filters", () => {
    expect(
      keys(filterFormRows(rows, { scope: "waiting", module: "Requisition" }, requester)),
    ).toEqual([]);
  });

  it("does not change the input array", () => {
    const copy = [...rows];

    filterFormRows(rows, { type: "purchase_order" }, requester);

    expect(rows).toEqual(copy);
  });
});

describe("sortFormRows", () => {
  const rows = [
    row({ key: "x:1", reference: "PO-0011", occurredAt: new Date("2026-12-02T00:00:00Z") }),
    row({ key: "x:2", reference: "PO-0002", occurredAt: new Date("2026-12-03T00:00:00Z") }),
    row({ key: "x:3", reference: "AR-0001", occurredAt: new Date("2026-12-01T00:00:00Z") }),
  ];

  it("sorts by date in either direction", () => {
    expect(sortFormRows(rows, "occurredAt", "desc").map((r) => r.key)).toEqual([
      "x:2",
      "x:1",
      "x:3",
    ]);
    expect(sortFormRows(rows, "occurredAt", "asc").map((r) => r.key)).toEqual([
      "x:3",
      "x:1",
      "x:2",
    ]);
  });

  it("sorts references by their numbers, not character by character", () => {
    expect(sortFormRows(rows, "reference", "asc").map((r) => r.reference)).toEqual([
      "AR-0001",
      "PO-0002",
      "PO-0011",
    ]);
  });

  it("returns a new array", () => {
    const sorted = sortFormRows(rows, "reference", "asc");

    expect(sorted).not.toBe(rows);
    expect(rows.map((r) => r.key)).toEqual(["x:1", "x:2", "x:3"]);
  });
});

describe("paginateRows", () => {
  const items = Array.from({ length: 53 }, (_, index) => index + 1);

  it("returns the requested page and totals", () => {
    expect(paginateRows(items, 2, 25)).toEqual({
      rows: items.slice(25, 50),
      page: 2,
      pageSize: 25,
      total: 53,
      pageCount: 3,
    });
  });

  it("returns the short last page", () => {
    expect(paginateRows(items, 3, 25).rows).toEqual([51, 52, 53]);
  });

  it("clamps a page past the end to the last page and below 1 to the first", () => {
    expect(paginateRows(items, 99, 25).page).toBe(3);
    expect(paginateRows(items, 0, 25).page).toBe(1);
  });

  it("returns one empty page for no rows", () => {
    expect(paginateRows([], 1, 25)).toEqual({
      rows: [],
      page: 1,
      pageSize: 25,
      total: 0,
      pageCount: 1,
    });
  });
});
