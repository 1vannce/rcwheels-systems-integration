import { brand } from "@/lib/brand";
import {
  formatCents,
  formatPoNumber,
  lineTotalCents,
  moneyToCents,
} from "@/modules/purchasing";

import type { SupplierReceiptDetail } from "../types/delivery.type";
import { formatQuantity } from "../utils/quantity.util";
import { formatSupplierReceiptNumber } from "../utils/receipt-number.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

/**
 * The printable Supplier Receipt for one recorded delivery. It is a read-only
 * view over the receipt, its PO lines, and the sign-off, so printing it can
 * never change stock or a PO figure.
 */
export function SupplierReceiptSheet({ receipt }: { receipt: SupplierReceiptDetail }) {
  const signed = receipt.signedAt !== null;

  return (
    <article className="print-document mx-auto w-full max-w-4xl rounded-lg border bg-card p-6 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {brand.name}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Supplier Receipt
          </h1>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            {formatSupplierReceiptNumber(receipt.supplierReceiptId)} · PO{" "}
            {formatPoNumber(receipt.purchaseOrderId)}
          </p>
        </div>
        <span
          className={
            signed
              ? "rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-800"
              : "rounded-full border border-amber-600/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800"
          }
        >
          {signed ? "Signed" : "Unsigned"}
        </span>
      </header>

      <section className="grid gap-6 border-b py-4 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Supplier
          </h2>
          <p className="mt-1 font-medium">{receipt.supplier.supplierName}</p>
          {receipt.supplier.contactPerson && (
            <p className="text-sm">{receipt.supplier.contactPerson}</p>
          )}
          {receipt.supplier.contactDetails && (
            <p className="text-sm text-muted-foreground">{receipt.supplier.contactDetails}</p>
          )}
          {receipt.supplier.address && (
            <p className="text-sm text-muted-foreground">{receipt.supplier.address}</p>
          )}
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Delivery receipt no.</dt>
          <dd className="font-medium">{receipt.deliveryReceiptNo}</dd>
          <dt className="text-muted-foreground">Invoice no.</dt>
          <dd>{receipt.invoiceNo ?? "—"}</dd>
          <dt className="text-muted-foreground">Received</dt>
          <dd>{dateFormat.format(receipt.receivedAt)}</dd>
          <dt className="text-muted-foreground">Delivered by</dt>
          <dd>{receipt.deliveredByName ?? "—"}</dd>
        </dl>
      </section>

      <section className="py-4">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Ordered</th>
              <th className="px-2 py-2 text-right font-medium">Delivered</th>
              <th className="px-2 py-2 text-right font-medium">Accepted</th>
              <th className="px-2 py-2 text-right font-medium">Rejected</th>
              <th className="px-2 py-2 text-right font-medium">Unit price</th>
              <th className="py-2 pl-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {receipt.lines.map((line) => (
              <tr key={line.supplierReceiptLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <p className="font-medium">
                    {line.itemCode} {line.itemName}
                  </p>
                  {line.inspectionNotes && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Note: {line.inspectionNotes}
                    </p>
                  )}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.orderedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.deliveredQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.acceptedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.rejectedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  ₱{formatCents(moneyToCents(line.unitPrice))}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  ₱{formatCents(lineTotalCents(line.acceptedQty, line.unitPrice))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={7} className="pt-3 text-right text-sm font-medium">
                Accepted total
              </td>
              <td className="pt-3 pl-2 text-right text-sm font-semibold tabular-nums">
                ₱{formatCents(receipt.acceptedTotalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">
          Amount is accepted quantity × PO line price. Rejected items are not posted to
          stock and stay outstanding on the purchase order.
        </p>
      </section>

      <section className="grid gap-8 border-t pt-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Received by
          </h2>
          <p className="mt-8 border-t pt-1 text-sm font-medium">{receipt.receivedByName}</p>
          <p className="text-xs text-muted-foreground">
            {signed && receipt.signedAt
              ? `Signed ${dateFormat.format(receipt.signedAt)}${
                  receipt.signedByName ? ` by ${receipt.signedByName}` : ""
                }`
              : "Not signed in the system yet"}
          </p>
        </div>
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Delivered by
          </h2>
          <p className="mt-8 border-t pt-1 text-sm font-medium">
            {receipt.deliveredByName ?? "\u00a0"}
          </p>
          <p className="text-xs text-muted-foreground">Signature</p>
        </div>
      </section>
    </article>
  );
}
