import { DocumentSheet, DocumentSignature } from "@/components/document-sheet";
import { formatQuantity } from "@/modules/inventory";

import type { PurchaseOrderPrintDto } from "../types/purchasing.print.type";
import type { PurchaseOrderStatus } from "../types/purchasing.dto";
import { formatCents, moneyToCents } from "../utils/money.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const deliveryDateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

const statusLabels: Record<PurchaseOrderStatus, string> = {
  pending_approval: "Pending Approval",
  for_revision: "For Revision",
  approved: "Approved",
  placed: "Placed",
  partially_received: "Partially Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

/** The printable Purchase Order for one version. Read-only. */
export function PurchaseOrderSheet({ order }: { order: PurchaseOrderPrintDto }) {
  return (
    <DocumentSheet
      title="Purchase Order"
      meta={`${order.poNumber} · version ${order.currentVersion}`}
      status={{
        label: statusLabels[order.status],
        tone:
          order.status === "closed"
            ? "done"
            : order.status === "cancelled"
              ? "closed"
              : "pending",
      }}
    >
      <section className="grid gap-6 border-b py-4 @lg:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Supplier
          </h2>
          <p className="mt-1 font-medium">{order.supplierName}</p>
          {order.supplierContactPerson && (
            <p className="text-sm">{order.supplierContactPerson}</p>
          )}
          {order.supplierContactDetails && (
            <p className="text-sm text-muted-foreground">
              {order.supplierContactDetails}
            </p>
          )}
          {order.supplierAddress && (
            <p className="text-sm text-muted-foreground">{order.supplierAddress}</p>
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            {order.sourceRfNumber === null
              ? "Reorder purchase, not tied to a requisition."
              : `Source requisition ${order.sourceRfNumber}.`}
          </p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Prepared by</dt>
          <dd>{order.preparedByName}</dd>
          <dt className="text-muted-foreground">Approved by</dt>
          <dd>{order.approvedByName ?? "—"}</dd>
          <dt className="text-muted-foreground">Ordered</dt>
          <dd>{order.orderedAt ? dateFormat.format(order.orderedAt) : "—"}</dd>
          <dt className="text-muted-foreground">Approved</dt>
          <dd>{order.approvedAt ? dateFormat.format(order.approvedAt) : "—"}</dd>
          {order.deliveryAddress && (
            <>
              <dt className="text-muted-foreground">Delivery address</dt>
              <dd>{order.deliveryAddress}</dd>
            </>
          )}
          {order.expectedDeliveryDate && (
            <>
              <dt className="text-muted-foreground">Expected delivery</dt>
              <dd>{deliveryDateFormat.format(order.expectedDeliveryDate)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Delivery terms</dt>
          <dd>{order.deliveryTerms ?? "—"}</dd>
        </dl>
      </section>

      <section className="overflow-x-auto py-4 print:overflow-visible">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">Unit</th>
              <th className="px-2 py-2 text-right font-medium">Ordered</th>
              <th className="px-2 py-2 text-right font-medium">Unit price</th>
              <th className="py-2 pl-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => (
              <tr key={line.purchaseOrderLineId} className="border-b align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{line.itemCode}</span> {line.itemName}
                </td>
                <td className="px-2 py-2 text-muted-foreground">{line.unit}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatQuantity(line.orderedQty)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  ₱{formatCents(moneyToCents(line.unitPrice))}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  ₱{formatCents(line.lineTotalCents)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="pt-3 text-right text-sm">
                Delivery fee
              </td>
              <td className="pt-3 pl-2 text-right text-sm tabular-nums">
                ₱{formatCents(moneyToCents(order.deliveryFee))}
              </td>
            </tr>
            <tr>
              <td colSpan={4} className="pt-1 text-right text-sm">
                Discount
              </td>
              <td className="pt-1 pl-2 text-right text-sm tabular-nums">
                ₱{formatCents(moneyToCents(order.discount))}
              </td>
            </tr>
            <tr>
              <td colSpan={4} className="pt-1 text-right text-sm font-semibold">
                Total
              </td>
              <td className="pt-1 pl-2 text-right text-sm font-semibold tabular-nums">
                ₱{formatCents(order.totalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="grid gap-8 border-t pt-6 @lg:grid-cols-2 print:grid-cols-2">
        <DocumentSignature label="Prepared by" name={order.preparedByName} detail="Signature" />
        <DocumentSignature
          label="Approved by Accounting"
          name={order.approvedByName ?? ""}
          detail={order.approvedAt ? dateFormat.format(order.approvedAt) : "Signature"}
        />
      </section>
    </DocumentSheet>
  );
}
