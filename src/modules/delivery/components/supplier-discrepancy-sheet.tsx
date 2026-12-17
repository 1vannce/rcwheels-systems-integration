import { DocumentSheet, DocumentSignature } from "@/components/document-sheet";

import type { SupplierDiscrepancyPrintDto } from "../types/delivery.print.type";
import type { SupplierDiscrepancyStatus } from "../types/supplier-discrepancy.type";
import { formatQuantity } from "../utils/quantity.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const statusLabels: Record<SupplierDiscrepancyStatus, string> = {
  open: "Open",
  agreed: "Agreed",
  resolved: "Resolved",
};

const actionLabels: Record<string, string> = {
  replace: "Replacement delivery",
  credit: "Credit",
  cancel: "Cancel the balance",
};

/** The printable Supplier Discrepancy Report. Summary only, no free text. */
export function SupplierDiscrepancySheet({
  report,
}: {
  report: SupplierDiscrepancyPrintDto;
}) {
  return (
    <DocumentSheet
      title="Supplier Discrepancy Report"
      meta={`${report.sdrNumber} · ${report.poNumber}`}
      status={{
        label: statusLabels[report.status],
        tone: report.status === "resolved" ? "done" : "pending",
      }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Supplier
          </h2>
          <p className="mt-1 font-medium">{report.supplierName}</p>
          <p className="text-sm text-muted-foreground">Against {report.poNumber}</p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Reported by</dt>
          <dd>{report.reportedByName}</dd>
          <dt className="text-muted-foreground">Reported</dt>
          <dd>{dateFormat.format(report.reportedAt)}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd className="font-medium">{statusLabels[report.status]}</dd>
        </dl>
      </section>

      <section className="overflow-x-auto py-4 print:overflow-visible">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Affected</th>
              <th className="py-2 pl-2 text-right font-medium">Still outstanding</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b align-top">
              <td className="py-2 pr-3">
                <span className="font-medium">{report.itemCode}</span> {report.itemName}
              </td>
              <td className="px-2 py-2 text-muted-foreground">{report.unit}</td>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatQuantity(report.affectedQty)}
              </td>
              <td className="py-2 pl-2 text-right tabular-nums">
                {formatQuantity(report.outstandingQty)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="border-b py-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Supplier commitment
        </h2>
        {report.commitment ? (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Action</dt>
            <dd className="font-medium">
              {actionLabels[report.commitment.agreedAction] ??
                report.commitment.agreedAction}
            </dd>
            <dt className="text-muted-foreground">Committed quantity</dt>
            <dd className="tabular-nums">
              {formatQuantity(report.commitment.committedQty)} {report.unit}
            </dd>
            <dt className="text-muted-foreground">Expected</dt>
            <dd>{dateFormat.format(report.commitment.expectedDeliveryDate)}</dd>
            <dt className="text-muted-foreground">Commitment status</dt>
            <dd>{report.commitment.status}</dd>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            No supplier commitment recorded yet.
          </p>
        )}
        {report.resolutionAction && (
          <p className="mt-2 text-sm text-muted-foreground">
            Resolution: {report.resolutionAction}
          </p>
        )}
      </section>

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature
          label="Reported by"
          name={report.reportedByName}
          detail={dateFormat.format(report.reportedAt)}
        />
        <DocumentSignature label="Supplier representative" name="" detail="Signature" />
      </section>
    </DocumentSheet>
  );
}
