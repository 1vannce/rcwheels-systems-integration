import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { InFlightTable } from "@/components/in-flight-table";
import { TableFilterBar } from "@/components/table-filter-bar";
import { TablePagination } from "@/components/table-pagination";
import { buildTableHref, parseTableParams, type SearchParamsRecord } from "@/lib/table-params";
import {
  inFlightStageLabels,
  inFlightStages,
  paginateRows,
  requireUser,
  type InFlightRow,
  type InFlightStage,
} from "@/modules/core";
import { listInFlightRowsService } from "@/modules/delivery";

export const metadata: Metadata = { title: "Requests in flight" };

// The page reads the signed-in user and every module's stage data at request
// time, so it waits for that data instead of showing a shell.
export const instant = false;

const sortKeys = [
  "submittedAt",
  "daysOpen",
  "daysInStage",
  "rfNumber",
  "requesterName",
  "stageLabel",
] as const;

type SortKey = (typeof sortKeys)[number];

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

function manilaDay(date: Date): string {
  return new Date(date.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

function matchesQuery(row: InFlightRow, query: string): boolean {
  const haystack = [
    row.rfNumber,
    row.requesterName,
    row.approvalStatus,
    row.stageLabel,
    row.nextAction,
    row.purchaseRequisition?.reference,
    row.purchaseOrder?.reference,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

function compareRows(a: InFlightRow, b: InFlightRow, key: SortKey): number {
  switch (key) {
    case "submittedAt":
      return a.submittedAt.getTime() - b.submittedAt.getTime();
    case "daysOpen":
      return a.daysOpen - b.daysOpen;
    case "daysInStage":
      return a.daysInStage - b.daysInStage;
    case "rfNumber":
      return a.rfNumber.localeCompare(b.rfNumber, "en", { numeric: true });
    case "requesterName":
      return a.requesterName.localeCompare(b.requesterName, "en");
    case "stageLabel":
      return a.stageLabel.localeCompare(b.stageLabel, "en");
  }
}

export default async function InFlightPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const user = await requireUser();
  const params = parseTableParams((await searchParams) ?? {}, {
    sortKeys,
    defaultDir: "asc",
    filters: {
      stage: inFlightStages,
      urgent: ["1"],
      q: "text",
      from: "date",
      to: "date",
    },
  });

  const rows = await listInFlightRowsService(user);
  const query = params.filters.q?.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (params.filters.stage && row.stage !== (params.filters.stage as InFlightStage)) {
      return false;
    }

    if (params.filters.urgent === "1" && !row.isUrgent) {
      return false;
    }

    if (query && !matchesQuery(row, query)) {
      return false;
    }

    const day = manilaDay(row.submittedAt);

    if (params.filters.from && day < params.filters.from) {
      return false;
    }

    if (params.filters.to && day > params.filters.to) {
      return false;
    }

    return true;
  });

  const direction = params.dir === "asc" ? 1 : -1;
  const sorted = [...filtered].sort(
    (a, b) =>
      compareRows(a, b, params.sort) * direction ||
      a.rfNumber.localeCompare(b.rfNumber, "en", { numeric: true }),
  );
  const page = paginateRows(sorted, params.page, params.pageSize);

  const hrefForPage = (nextPage: number) =>
    buildTableHref("/in-flight", {
      ...params.filters,
      sort: params.sort,
      dir: params.dir,
      page: nextPage,
    });

  return (
    <>
      <PageHeader
        title="Requests in flight"
        description="Every request you may read, with its purchasing, receiving, delivery, and resolution stage in one row."
      />
      <TableFilterBar
        action="/in-flight"
        hidden={{ sort: params.sort, dir: params.dir }}
        fields={[
          {
            kind: "select",
            name: "stage",
            label: "Stage",
            value: params.filters.stage,
            options: inFlightStages.map((stage) => ({
              value: stage,
              label: inFlightStageLabels[stage],
            })),
          },
          {
            kind: "select",
            name: "urgent",
            label: "Urgency",
            value: params.filters.urgent,
            allLabel: "All requests",
            options: [{ value: "1", label: "Urgent only" }],
          },
          {
            kind: "search",
            name: "q",
            label: "Search",
            value: params.filters.q,
            placeholder: "RF, requester, PR, or PO",
          },
          {
            kind: "date",
            name: "from",
            label: "Submitted from",
            value: params.filters.from,
          },
          {
            kind: "date",
            name: "to",
            label: "Submitted to",
            value: params.filters.to,
          },
        ]}
      />
      <InFlightTable rows={page.rows} />
      <TablePagination
        page={page.page}
        pageSize={page.pageSize}
        total={page.total}
        hrefForPage={hrefForPage}
      />
    </>
  );
}
