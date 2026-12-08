import Link from "next/link";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  exceptionCategoryLabels,
  exceptionSeverityLabels,
  type ExceptionRow,
  type ExceptionSeverity,
} from "@/modules/core";

const DAY_MS = 24 * 60 * 60 * 1000;

const severityTones: Record<ExceptionSeverity, "stopped" | "waiting" | "closed"> = {
  high: "stopped",
  medium: "waiting",
  low: "closed",
};

function ageInDays(date: Date): number {
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / DAY_MS));
}

const columns: readonly DataTableColumn<ExceptionRow>[] = [
  {
    key: "category",
    header: "Category",
    cell: (row) => exceptionCategoryLabels[row.category],
    className: "whitespace-nowrap",
  },
  {
    key: "severity",
    header: "Severity",
    cell: (row) => (
      <StatusBadge tone={severityTones[row.severity]}>
        {exceptionSeverityLabels[row.severity]}
      </StatusBadge>
    ),
    className: "whitespace-nowrap",
  },
  {
    key: "record",
    header: "Record",
    cell: (row) => (
      <span className="font-medium whitespace-nowrap">{row.title}</span>
    ),
  },
  {
    key: "reference",
    header: "Reference",
    cell: (row) => (
      <span className="whitespace-nowrap tabular-nums">{row.reference}</span>
    ),
  },
  {
    key: "age",
    header: "Age",
    align: "right",
    cell: (row) => (
      <span className="whitespace-nowrap tabular-nums">
        {ageInDays(row.occurredAt)} day{ageInDays(row.occurredAt) === 1 ? "" : "s"}
      </span>
    ),
  },
  {
    key: "owner",
    header: "Owner",
    cell: (row) => row.ownerName,
    className: "whitespace-nowrap",
  },
  {
    key: "detail",
    header: "Detail",
    cell: (row) => (
      <span className="text-sm text-muted-foreground">{row.detail}</span>
    ),
  },
  {
    key: "link",
    header: "Link",
    align: "right",
    cell: (row) =>
      row.href ? (
        <Link
          href={row.href}
          className="whitespace-nowrap text-primary underline-offset-4 hover:underline"
        >
          Open
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

/** The role-filtered exception work list. */
export function ExceptionTable({ rows }: { rows: readonly ExceptionRow[] }) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowKey={(row) => row.key}
      empty="No exceptions match these filters."
      caption="Exceptions"
    />
  );
}
