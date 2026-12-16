import { DocumentSheet, DocumentSignature } from "@/components/document-sheet";

import type { RequesterDiscrepancyPrintDto } from "../types/delivery.print.type";
import type { InternalDiscrepancyStatus } from "../types/delivery.type";
import { formatQuantity } from "../utils/quantity.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const statusLabels: Record<InternalDiscrepancyStatus, string> = {
  pending_resolution: "Pending Resolution",
  replacement_approved: "Replacement Approved",
  cancelled: "Cancelled",
};

/** The printable Requester Discrepancy Report. Read-only. */
export function RequesterDiscrepancySheet({
  report,
}: {
  report: RequesterDiscrepancyPrintDto;
}) {
  return (
    <DocumentSheet
      title="Requester Discrepancy Report"
      meta={`${report.rdrNumber} · ${report.rfNumber}`}
      status={{
        label: statusLabels[report.status],
        tone:
          report.status === "pending_resolution"
            ? "pending"
            : report.status === "cancelled"
              ? "closed"
              : "done",
      }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Request
          </h2>
          <p className="mt-1 font-medium">{report.rfNumber}</p>
          <p className="text-sm text-muted-foreground">For {report.requesterName}</p>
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
              <th className="py-2 pl-2 text-right font-medium">Returned</th>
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
                {formatQuantity(report.returnedQty)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {(report.problem || report.resolutionAction) && (
        <section className="border-b py-4">
          {report.problem && (
            <>
              <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Problem
              </h2>
              <p className="mt-1 text-sm">{report.problem}</p>
            </>
          )}
          {report.resolutionAction && (
            <p className="mt-2 text-sm text-muted-foreground">
              Resolution: {report.resolutionAction}
            </p>
          )}
        </section>
      )}

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature
          label="Reported by"
          name={report.reportedByName}
          detail={dateFormat.format(report.reportedAt)}
        />
        <DocumentSignature label="Resolved by" name="" detail="Signature" />
      </section>
    </DocumentSheet>
  );
}
