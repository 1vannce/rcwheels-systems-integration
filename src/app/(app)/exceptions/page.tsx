import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { ExceptionTable } from "@/components/exception-table";
import { TableFilterBar } from "@/components/table-filter-bar";
import { TablePagination } from "@/components/table-pagination";
import { buildTableHref, parseTableParams, type SearchParamsRecord } from "@/lib/table-params";
import {
  exceptionCategories,
  exceptionCategoryLabels,
  exceptionSeverities,
  exceptionSeverityLabels,
  paginateRows,
  requireUser,
  type ExceptionCategory,
  type ExceptionRow,
  type ExceptionSeverity,
} from "@/modules/core";
import { listExceptionRowsService } from "@/modules/delivery";

export const metadata: Metadata = { title: "Exceptions" };

// The page reads the signed-in user and every module's exception rows at
// request time, so it waits for that data instead of showing a shell.
export const instant = false;

const sortKeys = [
  "severity",
  "occurredAt",
  "category",
  "reference",
  "ownerName",
] as const;

type SortKey = (typeof sortKeys)[number];

const severityRank: Record<ExceptionSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function compareRows(a: ExceptionRow, b: ExceptionRow, key: SortKey): number {
  switch (key) {
    case "severity":
      return severityRank[a.severity] - severityRank[b.severity];
    case "occurredAt":
      return a.occurredAt.getTime() - b.occurredAt.getTime();
    case "category":
      return exceptionCategoryLabels[a.category].localeCompare(
        exceptionCategoryLabels[b.category],
      );
    case "reference":
      return a.reference.localeCompare(b.reference, "en", { numeric: true });
    case "ownerName":
      return a.ownerName.localeCompare(b.ownerName, "en");
  }
}

function matchesQuery(row: ExceptionRow, query: string): boolean {
  return [
    row.title,
    row.reference,
    row.detail,
    row.ownerName,
    exceptionCategoryLabels[row.category],
  ]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

export default async function ExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const user = await requireUser();
  const params = parseTableParams((await searchParams) ?? {}, {
    sortKeys,
    defaultDir: "asc",
    filters: {
      category: exceptionCategories,
      severity: exceptionSeverities,
      q: "text",
    },
  });

  const rows = await listExceptionRowsService(user);
  const query = params.filters.q?.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (
      params.filters.category &&
      row.category !== (params.filters.category as ExceptionCategory)
    ) {
      return false;
    }

    if (
      params.filters.severity &&
      row.severity !== (params.filters.severity as ExceptionSeverity)
    ) {
      return false;
    }

    return !query || matchesQuery(row, query);
  });

  const direction = params.dir === "asc" ? 1 : -1;
  const sorted = [...filtered].sort(
    (a, b) =>
      compareRows(a, b, params.sort) * direction ||
      a.key.localeCompare(b.key),
  );
  const page = paginateRows(sorted, params.page, params.pageSize);

  const hrefForPage = (nextPage: number) =>
    buildTableHref("/exceptions", {
      ...params.filters,
      sort: params.sort,
      dir: params.dir,
      page: nextPage,
    });

  return (
    <>
      <PageHeader
        title="Exceptions"
        description="Records that need attention now: stock exceptions, discrepancies, pending counts, and purchase work, filtered to your role."
      />
      <TableFilterBar
        action="/exceptions"
        hidden={{ sort: params.sort, dir: params.dir }}
        fields={[
          {
            kind: "select",
            name: "category",
            label: "Category",
            value: params.filters.category,
            options: exceptionCategories.map((category) => ({
              value: category,
              label: exceptionCategoryLabels[category],
            })),
          },
          {
            kind: "select",
            name: "severity",
            label: "Severity",
            value: params.filters.severity,
            options: exceptionSeverities.map((severity) => ({
              value: severity,
              label: exceptionSeverityLabels[severity],
            })),
          },
          {
            kind: "search",
            name: "q",
            label: "Search",
            value: params.filters.q,
            placeholder: "Reference, record, or owner",
          },
        ]}
      />
      <ExceptionTable rows={page.rows} />
      <TablePagination
        page={page.page}
        pageSize={page.pageSize}
        total={page.total}
        hrefForPage={hrefForPage}
      />
    </>
  );
}
