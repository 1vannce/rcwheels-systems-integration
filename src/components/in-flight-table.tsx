import Link from "next/link";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge, UrgentBadge } from "@/components/ui/status-badge";
import { roleLabels, type InFlightRow } from "@/modules/core";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

function purchaseCell(
  ref: InFlightRow["purchaseRequisition"],
): React.ReactNode {
  if (!ref) {
    return <span className="text-muted-foreground">Not raised</span>;
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="font-medium">{ref.reference}</span>
      <StatusBadge tone={ref.statusTone}>{ref.statusLabel}</StatusBadge>
    </div>
  );
}

const columns: readonly DataTableColumn<InFlightRow>[] = [
  {
    key: "rf",
    header: "RF",
    cell: (row) => (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          {row.href ? (
            <Link
              href={row.href}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {row.rfNumber}
            </Link>
          ) : (
            <span className="font-medium">{row.rfNumber}</span>
          )}
          {row.isUrgent && <UrgentBadge />}
        </div>
        <span className="text-xs text-muted-foreground">{row.requesterName}</span>
      </div>
    ),
    className: "whitespace-nowrap",
  },
  {
    key: "submitted",
    header: "Submitted",
    cell: (row) => (
      <div className="flex flex-col gap-0.5 whitespace-nowrap">
        <span>{dateFormat.format(row.submittedAt)}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {row.daysOpen} day{row.daysOpen === 1 ? "" : "s"} open
        </span>
      </div>
    ),
  },
  {
    key: "approval",
    header: "Approval",
    cell: (row) => (
      <div className="flex flex-col gap-0.5 whitespace-nowrap">
        <span className="font-medium">{row.approvalStatus}</span>
        <span className="text-xs text-muted-foreground">
          {row.approverName ?? "—"}
        </span>
      </div>
    ),
  },
  {
    key: "stock",
    header: "Stock",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">{row.stockSummary}</span>
    ),
  },
  {
    key: "pr",
    header: "PR",
    cell: (row) => purchaseCell(row.purchaseRequisition),
    className: "whitespace-nowrap",
  },
  {
    key: "po",
    header: "PO",
    cell: (row) => purchaseCell(row.purchaseOrder),
    className: "whitespace-nowrap",
  },
  {
    key: "receiving",
    header: "Receiving",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">{row.receivingSummary}</span>
    ),
  },
  {
    key: "delivery",
    header: "Delivery",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">{row.deliverySummary}</span>
    ),
  },
  {
    key: "ar",
    header: "AR",
    cell: (row) => (
      <StatusBadge
        tone={
          row.acknowledgementReceipt === "Signed"
            ? "done"
            : row.acknowledgementReceipt === "Pending"
              ? "waiting"
              : "closed"
        }
      >
        {row.acknowledgementReceipt}
      </StatusBadge>
    ),
    className: "whitespace-nowrap",
  },
  {
    key: "resolution",
    header: "Resolution",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">{row.resolutionSummary}</span>
    ),
  },
  {
    key: "stage",
    header: "Stage",
    cell: (row) => (
      <StatusBadge tone={row.stage === "done" ? "done" : "waiting"}>
        {row.stageLabel}
      </StatusBadge>
    ),
    className: "whitespace-nowrap",
  },
  {
    key: "owner",
    header: "Current owner",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">
        {row.currentOwnerRole ? roleLabels[row.currentOwnerRole] : "—"}
      </span>
    ),
  },
  {
    key: "next",
    header: "Next action",
    cell: (row) => (
      <span className="whitespace-nowrap text-sm">{row.nextAction}</span>
    ),
  },
  {
    key: "daysInStage",
    header: "Days in stage",
    align: "right",
    cell: (row) => (
      <span className="tabular-nums">{row.daysInStage}</span>
    ),
  },
];

/** The in-flight stage matrix for every readable request. */
export function InFlightTable({ rows }: { rows: readonly InFlightRow[] }) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowKey={(row) => row.key}
      empty="No requests match these filters."
      caption="Requests in flight"
    />
  );
}
