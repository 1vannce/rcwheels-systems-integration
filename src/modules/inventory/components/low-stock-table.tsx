import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";

import { formatQuantity } from "../services/quantity.service";
import type { LowStockItem, ReorderCoverage } from "../types/reorder.type";

/** Same display format as the purchasing module's document numbers. */
function documentNumber(prefix: "PO" | "PR", id: number): string {
  return `${prefix}-${String(id).padStart(4, "0")}`;
}

function CoverageCell({ coverage, unit }: { coverage: ReorderCoverage; unit: string }) {
  if (coverage.purchaseOrders.length === 0 && coverage.purchaseRequisitions.length === 0) {
    return <span className="text-muted-foreground">No open coverage</span>;
  }

  return (
    <ul className="flex flex-col gap-0.5">
      {coverage.purchaseOrders.map((po) => (
        <li key={`po-${po.purchaseOrderId}`} className="whitespace-nowrap">
          <span className="font-medium">{documentNumber("PO", po.purchaseOrderId)}</span>{" "}
          {formatQuantity(po.outstandingQty)} {unit} outstanding
        </li>
      ))}
      {coverage.purchaseRequisitions.map((pr) => (
        <li key={`pr-${pr.purchaseRequisitionId}`} className="whitespace-nowrap">
          <span className="font-medium">{documentNumber("PR", pr.purchaseRequisitionId)}</span>{" "}
          {formatQuantity(pr.unorderedQty)} {unit} not yet ordered
        </li>
      ))}
    </ul>
  );
}

/**
 * Items at or below their reorder point with the open PO and PR quantity that
 * already covers them. The point triggers this review; it is not an order
 * quantity.
 */
export function LowStockTable({ items }: { items: LowStockItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No items are at or below their reorder point."
        description="An item appears here when its available stock falls to or below a reorder point set on the item."
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="data-table">
        <thead>
          <tr>
            <th className="px-3 py-2">Code</th>
            <th className="px-3 py-2">Item</th>
            <th className="px-3 py-2">Unit</th>
            <th className="px-3 py-2 text-right">Usable</th>
            <th className="px-3 py-2 text-right">Reserved</th>
            <th className="px-3 py-2 text-right text-foreground">Available</th>
            <th className="px-3 py-2 text-right">Reorder point</th>
            <th className="px-3 py-2">Open coverage</th>
            <th className="px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {items.map((item) => (
            <tr key={item.itemId}>
              <td className="px-3 py-2 whitespace-nowrap">
                <Link
                  href={`/inventory/items/${item.itemId}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {item.itemCode}
                </Link>
              </td>
              <td className="px-3 py-2">{item.itemName}</td>
              <td className="px-3 py-2 text-muted-foreground">{item.unit}</td>
              <td className="px-3 py-2 text-right">{formatQuantity(item.usable)}</td>
              <td className="px-3 py-2 text-right">{formatQuantity(item.reserved)}</td>
              <td className="bg-accent/50 px-3 py-2 text-right font-semibold">
                {formatQuantity(item.available)}
              </td>
              <td className="px-3 py-2 text-right text-muted-foreground">
                {formatQuantity(item.reorderPoint)}
              </td>
              <td className="px-3 py-2">
                <CoverageCell coverage={item.coverage} unit={item.unit} />
              </td>
              <td className="px-3 py-2">
                {item.isIncomplete ? (
                  <StatusBadge tone="stopped">Needs a count</StatusBadge>
                ) : (
                  <StatusBadge tone="waiting">At or below reorder point</StatusBadge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
