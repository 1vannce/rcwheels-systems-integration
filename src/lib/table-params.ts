/** The plain object a Next page receives as `await searchParams`. */
export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export type SortDirection = "asc" | "desc";

/**
 * How one filter is checked: a list of allowed values, free text, or an ISO
 * date (`YYYY-MM-DD`). A value that fails the check is dropped.
 */
export type TableFilterRule = readonly string[] | "text" | "date";

export type TableParamsConfig<SortKey extends string, FilterKey extends string> = {
  /** Allowed sort keys; the first is the default. */
  sortKeys: readonly [SortKey, ...SortKey[]];
  defaultDir?: SortDirection;
  filters: Record<FilterKey, TableFilterRule>;
  pageSize?: number;
};

export type TableParams<SortKey extends string, FilterKey extends string> = {
  page: number;
  pageSize: number;
  sort: SortKey;
  dir: SortDirection;
  filters: Partial<Record<FilterKey, string>>;
};

export const DEFAULT_PAGE_SIZE = 25;

const MAX_TEXT_LENGTH = 100;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function firstValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();

  return trimmed ? trimmed : undefined;
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function checkFilter(value: string, rule: TableFilterRule): string | undefined {
  if (rule === "text") {
    return value.slice(0, MAX_TEXT_LENGTH);
  }

  if (rule === "date") {
    return isValidIsoDate(value) ? value : undefined;
  }

  return rule.includes(value) ? value : undefined;
}

/**
 * Reads table state from the URL. Anything missing or invalid falls back to a
 * safe default: page 1, the first sort key, descending, and no filter.
 */
export function parseTableParams<SortKey extends string, FilterKey extends string>(
  searchParams: SearchParamsRecord,
  config: TableParamsConfig<SortKey, FilterKey>,
): TableParams<SortKey, FilterKey> {
  // Plain digits only: Number() would also accept "1e3" or "0x2".
  const pageText = firstValue(searchParams.page);
  const pageValue = pageText && /^\d+$/.test(pageText) ? Number(pageText) : NaN;
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;

  const sortValue = firstValue(searchParams.sort);
  const sort = config.sortKeys.find((key) => key === sortValue) ?? config.sortKeys[0];

  const dirValue = firstValue(searchParams.dir);
  const dir: SortDirection =
    dirValue === "asc" || dirValue === "desc" ? dirValue : (config.defaultDir ?? "desc");

  const filters: Partial<Record<FilterKey, string>> = {};

  for (const key of Object.keys(config.filters) as FilterKey[]) {
    const value = firstValue(searchParams[key]);
    const checked = value === undefined ? undefined : checkFilter(value, config.filters[key]);

    if (checked !== undefined) {
      filters[key] = checked;
    }
  }

  return { page, pageSize: config.pageSize ?? DEFAULT_PAGE_SIZE, sort, dir, filters };
}

/** Builds a link to `path` with the given params, leaving out empty values. */
export function buildTableHref(
  path: string,
  params: Record<string, string | number | null | undefined>,
): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }

  const search = query.toString();

  if (!search) {
    return path;
  }

  return `${path}${path.includes("?") ? "&" : "?"}${search}`;
}
