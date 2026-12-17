import {
  DocumentSheet,
  DocumentSignature,
} from "@/components/document-sheet";

import type { RequisitionPrintDto } from "../types/requisition.print.type";
import { formatQuantity } from "../utils/quantity.util";
import { requisitionStatusLabels } from "../utils/requisition-status.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

/** The printable Requisition Form for one request. Read-only. */
export function RequisitionFormSheet({ request }: { request: RequisitionPrintDto }) {
  const statusLabel = requisitionStatusLabels[request.status];
  const tone =
    request.status === "fulfilled"
      ? "done"
      : request.status === "cancelled" || request.status === "rejected"
        ? "closed"
        : "pending";

  return (
    <DocumentSheet
      title="Requisition Form"
      meta={request.rfNumber}
      status={{ label: statusLabel, tone }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Requested by
          </h2>
          <p className="mt-1 font-medium">{request.submittedByName}</p>
          <p className="text-sm text-muted-foreground">For {request.requesterName}</p>
          <p className="mt-2 text-sm">{request.purpose}</p>
          {request.isUrgent && (
            <p className="mt-2 text-sm font-medium text-amber-700">Urgent request</p>
          )}
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Submitted</dt>
          <dd>{dateFormat.format(request.submittedAt)}</dd>
          <dt className="text-muted-foreground">Delivery date</dt>
          <dd>{request.deliveryDate}</dd>
          <dt className="text-muted-foreground">Delivery location</dt>
          <dd>{request.deliveryLocation}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd className="font-medium">{statusLabel}</dd>
        </dl>
      </section>

      <section className="overflow-x-auto py-4 print:overflow-visible">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Requested</th>
              <th className="px-2 py-2 text-right font-medium">Approved</th>
              <th className="py-2 pl-2 text-right font-medium">Cancelled</th>
            </tr>
          </thead>
          <tbody>
            {request.lines.map((line) => (
              <tr key={line.requisitionLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{line.itemCode}</span> {line.itemName}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.requestedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.approvedQty)}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  {formatQuantity(line.cancelledQty)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature label="Requested by" name={request.submittedByName} detail="Signature" />
        <DocumentSignature label="Approved by" name="" detail="Signature" />
      </section>
    </DocumentSheet>
  );
}
