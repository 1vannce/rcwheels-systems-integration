import Link from "next/link";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  formTypeLabels,
  type FormRow,
  type FormType,
} from "@/modules/core";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const moneyFormat = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * The order a form appears in a record chain. The plan's stages without a form
 * (reservation, dispatch, fulfilment) are represented by the rows that carry
 * their state instead of a separate row.
 */
const stages: readonly { formType: FormType; label: string }[] = [
  { formType: "requisition", label: "Request" },
  { formType: "purchase_requisition", label: "Purchase Request" },
  { formType: "purchase_order", label: "Purchase Order" },
  { formType: "supplier_receipt", label: "Supplier Receipt" },
  { formType: "acknowledgement_receipt", label: "Acceptance / AR" },
  { formType: "supplier_discrepancy", label: "Discrepancy" },
  { formType: "internal_discrepancy", label: "Discrepancy" },
  { formType: "return", label: "Return" },
  { formType: "stock_adjustment", label: "Inventory" },
  { formType: "sales_deduction", label: "Inventory" },
];

const stageIndex = new Map(stages.map((stage, index) => [stage.formType, index]));
const stageLabel = new Map(stages.map((stage) => [stage.formType, stage.label]));
const lastStage = stages.length;

function byStage(a: FormRow, b: FormRow): number {
  const order =
    (stageIndex.get(a.formType) ?? lastStage) -
    (stageIndex.get(b.formType) ?? lastStage);

  return order || a.occurredAt.getTime() - b.occurredAt.getTime();
}

function outstanding(row: FormRow): string {
  if (row.valueCents !== null) {
    return `₱${moneyFormat.format(row.valueCents / 100)}`;
  }

  return row.quantitySummary ?? "—";
}

const columns: readonly DataTableColumn<FormRow>[] = [
  {
    key: "stage",
    header: "Stage",
    cell: (row) => (
      <span className="whitespace-nowrap font-medium">
        {stageLabel.get(row.formType) ?? "Record"}
      </span>
    ),
  },
  {
    key: "form",
    header: "Form",
    cell: (row) => formTypeLabels[row.formType],
    className: "whitespace-nowrap",
  },
  {
    key: "reference",
    header: "Reference",
    cell: (row) => {
      const href = row.printHref ?? row.href;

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
    },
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
    key: "owner",
    header: "Owner",
    cell: (row) => row.ownerName,
    className: "whitespace-nowrap",
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusBadge tone={row.statusTone}>{row.statusLabel}</StatusBadge>,
    className: "whitespace-nowrap",
  },
  {
    key: "amount",
    header: "Qty / Value",
    align: "right",
    cell: (row) => <span className="tabular-nums">{outstanding(row)}</span>,
    className: "whitespace-nowrap",
  },
  {
    key: "open",
    header: "Open",
    align: "right",
    cell: (row) => {
      const href = row.printHref ?? row.href;

      return href ? (
        <Link
          href={href}
          className="text-primary underline-offset-4 hover:underline"
        >
          Open
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
  {
    key: "print",
    header: "Print",
    align: "right",
    cell: (row) =>
      row.printHref ? (
        <Link
          href={row.printHref}
          className="text-primary underline-offset-4 hover:underline"
        >
          Print
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

/** The read-only form chain for one request or purchase order. */
export function RelatedFormsTable({ rows }: { rows: readonly FormRow[] }) {
  const ordered = [...rows].sort(byStage);

  return (
    <DataTable
      columns={columns}
      rows={ordered}
      getRowKey={(row) => row.key}
      empty="No related forms yet."
      caption="Related forms"
    />
  );
}
