import { DocumentSheet, DocumentSignature } from "@/components/document-sheet";

import type { ReturnPrintDto } from "../types/delivery.print.type";
import type {
  InternalDiscrepancyStatus,
  ReturnStatus,
} from "../types/delivery.type";
import type { StockCondition } from "@/modules/inventory";
import { formatQuantity } from "../utils/quantity.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const statusLabels: Record<ReturnStatus, string> = {
  pending_inspection: "Awaiting inspection",
  held: "Held for reinspection",
  inspected: "Inspected",
};

const rdrStatusLabels: Record<InternalDiscrepancyStatus, string> = {
  pending_resolution: "Pending Resolution",
  replacement_approved: "Replacement Approved",
  cancelled: "Cancelled",
};

const conditionLabels: Record<StockCondition, string> = {
  usable: "Usable",
  damaged: "Damaged",
  hold: "Held / uncertain",
};

function latestInspection(report: ReturnPrintDto): Date | null {
  let latest: Date | null = null;

  for (const line of report.lines) {
    if (line.inspectedAt && (latest === null || line.inspectedAt > latest)) {
      latest = line.inspectedAt;
    }
  }

  return latest;
}

/** The printable Item Return. Read-only, with no inspection controls. */
export function ReturnSheet({ report }: { report: ReturnPrintDto }) {
  const inspectedAt = latestInspection(report);

  return (
    <DocumentSheet
      title="Item Return"
      meta={`${report.returnNumber} · ${report.rfNumber}`}
      status={{
        label: statusLabels[report.status],
        tone: report.status === "inspected" ? "done" : "pending",
      }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Request
          </h2>
          <p className="mt-1 font-medium">{report.rfNumber}</p>
          <p className="text-sm text-muted-foreground">For {report.requesterName}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {report.rdrNumber} · {rdrStatusLabels[report.rdrStatus]}
          </p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Received by</dt>
          <dd>{report.receivedByName}</dd>
          <dt className="text-muted-foreground">Returned</dt>
          <dd>{dateFormat.format(report.returnedAt)}</dd>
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
              <th className="px-2 py-2 text-right font-medium">Returned</th>
              <th className="px-2 py-2 font-medium">Condition</th>
              <th className="py-2 pl-2 font-medium">Inspected</th>
            </tr>
          </thead>
          <tbody>
            {report.lines.map((line) => (
              <tr key={line.returnLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{line.itemCode}</span> {line.itemName}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.returnedQty)}
                </td>
                <td className="px-2 py-2">{conditionLabels[line.condition]}</td>
                <td className="py-2 pl-2 text-muted-foreground">
                  {line.inspectedAt ? dateFormat.format(line.inspectedAt) : "Pending"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {(report.problem || report.resolutionAction) && (
        <section className="border-b py-4">
          {report.problem && (
            <>
              <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Reported problem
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
          label="Received by"
          name={report.receivedByName}
          detail={dateFormat.format(report.returnedAt)}
        />
        <DocumentSignature
          label="Inspected by"
          name=""
          detail={inspectedAt ? dateFormat.format(inspectedAt) : "Pending inspection"}
        />
      </section>
    </DocumentSheet>
  );
}
