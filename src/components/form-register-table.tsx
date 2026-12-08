import Link from "next/link";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formTypeLabels, roleLabels, type FormRow } from "@/modules/core";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const moneyFormat = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function outstanding(row: FormRow): string {
  if (row.valueCents !== null) {
    return `₱${moneyFormat.format(row.valueCents / 100)}`;
  }

  return row.quantitySummary ?? "—";
}

function nextAction(row: FormRow): string {
  return row.waitingForRoles.length === 0
    ? "—"
    : row.waitingForRoles.map((role) => roleLabels[role]).join(", ");
}

function referenceCell(row: FormRow) {
  // Open the page this viewer may use: the canonical page for owners, or the
  // read-only sheet for linked readers (FORMS_ACCESS plan 7.1). The row
  // services build `href` per viewer.
  const href = row.href ?? row.printHref;

  return href ? (
    <Link
      href={href}
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      {row.reference}
    </Link>
  ) : (
    <span className="font-medium">{row.reference}</span>
  );
}

const columns: readonly DataTableColumn<FormRow>[] = [
  {
    key: "reference",
    header: "Reference",
    cell: referenceCell,
    className: "whitespace-nowrap",
  },
  {
    key: "type",
    header: "Type",
    cell: (row) => formTypeLabels[row.formType],
    className: "whitespace-nowrap",
  },
  {
    key: "source",
    header: "Source",
    cell: (row) =>
      row.sourceReference && row.sourceHref ? (
        <Link
          href={row.sourceHref}
          className="text-primary underline-offset-4 hover:underline"
        >
          {row.sourceReference}
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    className: "whitespace-nowrap",
  },
  {
    key: "owner",
    header: "Owner",
    cell: (row) => row.ownerName,
    className: "whitespace-nowrap",
  },
  {
    key: "date",
    header: "Date",
    cell: (row) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {dateFormat.format(row.occurredAt)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusBadge tone={row.statusTone}>{row.statusLabel}</StatusBadge>,
    className: "whitespace-nowrap",
  },
  {
    key: "outstanding",
    header: "Outstanding",
    align: "right",
    cell: (row) => <span className="tabular-nums">{outstanding(row)}</span>,
    className: "whitespace-nowrap",
  },
  {
    key: "next",
    header: "Next action",
    cell: (row) => (
      <span className="text-muted-foreground">{nextAction(row)}</span>
    ),
    className: "whitespace-nowrap",
  },
  {
    key: "actions",
    header: "Actions",
    align: "right",
    cell: (row) => {
      const href = row.href ?? row.printHref;

      return (
        <div className="flex items-center justify-end gap-3 whitespace-nowrap">
          {href && (
            <Link
              href={href}
              className="text-primary underline-offset-4 hover:underline"
            >
              Open
            </Link>
          )}
          {row.printHref && (
            <Link
              href={row.printHref}
              className="text-primary underline-offset-4 hover:underline"
            >
              Print
            </Link>
          )}
        </div>
      );
    },
  },
];

/** The shared form register: every readable form as one filtered table. */
export function FormRegisterTable({ rows }: { rows: readonly FormRow[] }) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowKey={(row) => row.key}
      empty="No forms match these filters."
      caption="Form register"
    />
  );
}
