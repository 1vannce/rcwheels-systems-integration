import {
  DocumentSheet,
  DocumentSignature,
} from "@/components/document-sheet";

import type { AcknowledgementReceiptPrintDto } from "../types/requisition.print.type";
import { formatQuantity } from "../utils/quantity.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

/** The printable Acknowledgement Receipt for one dispatch. Read-only. */
export function AcknowledgementReceiptSheet({
  receipt,
}: {
  receipt: AcknowledgementReceiptPrintDto;
}) {
  const signed = receipt.signedAt !== null;

  return (
    <DocumentSheet
      title="Acknowledgement Receipt"
      meta={`${receipt.arNumber} · ${receipt.rfNumber}`}
      status={{ label: signed ? "Signed" : "Unsigned", tone: signed ? "done" : "pending" }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Request
          </h2>
          <p className="mt-1 font-medium">{receipt.rfNumber}</p>
          <p className="text-sm text-muted-foreground">
            Delivered by {receipt.deliveryPersonnel}
          </p>
          <p className="text-sm text-muted-foreground">Dispatch {receipt.dispatchStatus}</p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Prepared by</dt>
          <dd>{receipt.preparedByName}</dd>
          <dt className="text-muted-foreground">Prepared</dt>
          <dd>{dateFormat.format(receipt.preparedAt)}</dd>
          <dt className="text-muted-foreground">Signed by</dt>
          <dd>{receipt.signedByName ?? "—"}</dd>
          <dt className="text-muted-foreground">Signed</dt>
          <dd>{receipt.signedAt ? dateFormat.format(receipt.signedAt) : "—"}</dd>
        </dl>
      </section>

      <section className="overflow-x-auto py-4 print:overflow-visible">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Sent</th>
              <th className="px-2 py-2 text-right font-medium">Accepted</th>
              <th className="py-2 pl-2 text-right font-medium">Returned</th>
            </tr>
          </thead>
          <tbody>
            {receipt.lines.map((line) => (
              <tr key={line.dispatchLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{line.itemCode}</span> {line.itemName}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.sentQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.acceptedQty)}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  {formatQuantity(line.returnedQty)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature
          label="Prepared by"
          name={receipt.preparedByName}
          detail={dateFormat.format(receipt.preparedAt)}
        />
        <DocumentSignature
          label="Received by"
          name={receipt.signedByName ?? ""}
          detail={receipt.signedAt ? dateFormat.format(receipt.signedAt) : "Signature"}
        />
      </section>
    </DocumentSheet>
  );
}
