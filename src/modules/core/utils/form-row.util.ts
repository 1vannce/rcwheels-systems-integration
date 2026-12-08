import type { FormModule, FormRow, FormStatusTone, FormType } from "../types/form-row.type";
import type { AppUser } from "../types/user.type";

export const formRowScopes = ["all", "mine", "waiting"] as const;

export type FormRowScope = (typeof formRowScopes)[number];

export type FormRowFilters = {
  type?: FormType;
  module?: FormModule;
  status?: FormStatusTone;
  scope?: FormRowScope;
  /** Free text matched against reference, title, source, owner, and status. */
  q?: string;
  /** Inclusive `YYYY-MM-DD` bounds, read as Manila dates. */
  from?: string;
  to?: string;
};

export const formRowSortKeys = [
  "occurredAt",
  "reference",
  "title",
  "ownerName",
  "statusLabel",
] as const;

export type FormRowSortKey = (typeof formRowSortKeys)[number];

export type Page<Row> = {
  rows: Row[];
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
};

// Manila is UTC+8 all year (no daylight saving), so shift and read the ISO
// date. This avoids relying on a locale's date format matching `YYYY-MM-DD`.
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

function manilaDay(date: Date): string {
  return new Date(date.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

const textCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function newestFirst(a: FormRow, b: FormRow): number {
  return b.occurredAt.getTime() - a.occurredAt.getTime() || textCollator.compare(a.key, b.key);
}

/**
 * Joins the rows from several module services. A form reached through two
 * anchors appears once, newest first.
 *
 * The first copy of a key wins, so pass the group from the module that owns
 * the form first: its row links to the owner's page, while another module's
 * copy may link only to the read-only print sheet.
 */
export function mergeFormRows(...groups: readonly (readonly FormRow[])[]): FormRow[] {
  const byKey = new Map<string, FormRow>();

  for (const row of groups.flat()) {
    if (!byKey.has(row.key)) {
      byKey.set(row.key, row);
    }
  }

  return [...byKey.values()].sort(newestFirst);
}

/** Applies the register filters. `mine` and `waiting` are read from the viewer. */
export function filterFormRows(
  rows: readonly FormRow[],
  filters: FormRowFilters,
  viewer: Pick<AppUser, "userId" | "role">,
): FormRow[] {
  const query = filters.q?.trim().toLowerCase();

  return rows.filter((row) => {
    if (filters.type && row.formType !== filters.type) return false;
    if (filters.module && row.module !== filters.module) return false;
    if (filters.status && row.statusTone !== filters.status) return false;

    if (filters.scope === "mine" && !row.participantUserIds.includes(viewer.userId)) {
      return false;
    }

    if (filters.scope === "waiting" && !row.waitingForRoles.includes(viewer.role)) {
      return false;
    }

    if (filters.from || filters.to) {
      const day = manilaDay(row.occurredAt);

      if (filters.from && day < filters.from) return false;
      if (filters.to && day > filters.to) return false;
    }

    if (query) {
      // Match each field on its own so a query never spans two fields.
      const matches = [
        row.reference,
        row.title,
        row.sourceReference,
        row.ownerName,
        row.statusLabel,
      ].some((value) => value?.toLowerCase().includes(query));

      if (!matches) return false;
    }

    return true;
  });
}

/** Sorts a copy of the rows; ties keep a stable order by key. */
export function sortFormRows(
  rows: readonly FormRow[],
  key: FormRowSortKey,
  dir: "asc" | "desc",
): FormRow[] {
  const sign = dir === "asc" ? 1 : -1;

  return [...rows].sort((a, b) => {
    const order =
      key === "occurredAt"
        ? a.occurredAt.getTime() - b.occurredAt.getTime()
        : textCollator.compare(a[key], b[key]);

    return order * sign || textCollator.compare(a.key, b.key);
  });
}

/** One page of rows. A page past the end shows the last page instead. */
export function paginateRows<Row>(rows: readonly Row[], page: number, pageSize: number): Page<Row> {
  const size = Math.max(1, Math.floor(pageSize));
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page)), pageCount);
  const start = (current - 1) * size;

  return {
    rows: rows.slice(start, start + size),
    page: current,
    pageSize: size,
    total,
    pageCount,
  };
}
