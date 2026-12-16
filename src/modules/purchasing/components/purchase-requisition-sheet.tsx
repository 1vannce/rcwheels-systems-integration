import { DocumentSheet, DocumentSignature } from "@/components/document-sheet";
import { formatQuantity } from "@/modules/inventory";

import type { PurchaseRequisitionPrintDto } from "../types/purchasing.print.type";
import type {
  PurchaseRequisitionReason,
  PurchaseRequisitionStatus,
} from "../types/purchasing.dto";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const statusLabels: Record<PurchaseRequisitionStatus, string> = {
  open: "Open",
  covered: "Covered",
  cancelled: "Cancelled",
};

const reasonLabels: Record<PurchaseRequisitionReason, string> = {
  shortage: "Shortage",
  reorder: "Reorder",
};

/** The printable Purchase Request. Read-only and never a spending approval. */
export function PurchaseRequisitionSheet({
  request,
}: {
  request: PurchaseRequisitionPrintDto;
}) {
  return (
    <DocumentSheet
      title="Purchase Request"
      meta={`${request.prNumber} · ${reasonLabels[request.requestReason]}`}
      status={{
        label: statusLabels[request.status],
        tone:
          request.status === "open"
            ? "pending"
            : request.status === "cancelled"
              ? "closed"
              : "done",
      }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Requested by
          </h2>
          <p className="mt-1 font-medium">{request.requestedByName}</p>
          <p className="text-sm text-muted-foreground">
            {dateFormat.format(request.requestedAt)}
          </p>
          <p className="mt-2 text-sm">
            {request.sourceRfNumber === null
              ? "Reorder request, not tied to a requisition line."
              : `Source requisition ${request.sourceRfNumber}.`}
          </p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Reason</dt>
          <dd className="font-medium">{reasonLabels[request.requestReason]}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{statusLabels[request.status]}</dd>
          <dt className="text-muted-foreground">Lines</dt>
          <dd>{request.lines.length}</dd>
        </dl>
      </section>

      <section className="overflow-x-auto py-4 print:overflow-visible">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Requested</th>
              <th className="px-2 py-2 text-right font-medium">On PO</th>
              <th className="py-2 pl-2 text-right font-medium">Remaining</th>
            </tr>
          </thead>
          <tbody>
            {request.lines.map((line) => (
              <tr key={line.purchaseRequisitionLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{line.itemCode}</span> {line.itemName}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.requestedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.committedQty)}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  {formatQuantity(line.remainingQty)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">
          A purchase request authorizes no spending. Accounting approves the purchase order
          separately.
        </p>
      </section>

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature label="Requested by" name={request.requestedByName} detail="Signature" />
        <DocumentSignature label="Received by Purchasing" name="" detail="Signature" />
      </section>
    </DocumentSheet>
  );
}
