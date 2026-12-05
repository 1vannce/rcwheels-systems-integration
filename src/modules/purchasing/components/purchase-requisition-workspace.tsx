import Link from "next/link";

import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { compareQuantities, formatQuantity } from "@/modules/inventory";

import type {
  PurchaseRequisitionReason,
  PurchaseRequisitionStatus,
  PurchaseRequisitionWorkspaceDto,
  SupplierQuoteDto,
} from "../types/purchasing.dto";
import { formatPrNumber } from "../utils/pr-number.util";
import { SupplierQuoteComparison } from "./supplier-quote-comparison";
import { SupplierQuoteForm } from "./supplier-quote-form";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const reasonLabels: Record<PurchaseRequisitionReason, string> = {
  shortage: "Shortage",
  reorder: "Reorder",
};

const statusLabels: Record<PurchaseRequisitionStatus, string> = {
  open: "Open",
  covered: "Covered",
  cancelled: "Cancelled",
};

const statusTones: Record<PurchaseRequisitionStatus, StatusTone> = {
  open: "waiting",
  covered: "done",
  cancelled: "closed",
};

/**
 * One purchase request as Purchasing sees it: the demand, the latest quote per
 * supplier, and the form to record or revise an offer.
 */
export function PurchaseRequisitionWorkspace({
  workspace,
  quoteToRevise,
}: {
  workspace: PurchaseRequisitionWorkspaceDto;
  quoteToRevise: SupplierQuoteDto | null;
}) {
  const {
    purchaseRequisition,
    quotes,
    suppliers,
    quoteUsage,
    canManageQuotes,
  } = workspace;
  const sourceRequisitionId =
    purchaseRequisition.lines.find((line) => line.requisitionId !== null)
      ?.requisitionId ?? null;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">PR number</p>
          <p className="mt-1 font-medium">
            {formatPrNumber(purchaseRequisition.purchaseRequisitionId)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Status</p>
          <div className="mt-1">
            <StatusBadge tone={statusTones[purchaseRequisition.status]}>
              {statusLabels[purchaseRequisition.status]}
            </StatusBadge>
          </div>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Requested by</p>
          <p className="mt-1 font-medium">
            {purchaseRequisition.requestedByName}
          </p>
          <p className="text-xs text-muted-foreground">
            {dateFormat.format(purchaseRequisition.requestedAt)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Reason</p>
          <p className="mt-1 font-medium">
            {reasonLabels[purchaseRequisition.requestReason]}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Source request</p>
          <p className="mt-1 font-medium">
            {sourceRequisitionId === null ? (
              "Inventory reorder"
            ) : (
              <Link
                href={`/requisitions/${sourceRequisitionId}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                Request #{sourceRequisitionId}
              </Link>
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Items</p>
          <p className="mt-1 font-medium tabular-nums">
            {purchaseRequisition.lines.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Quotes</p>
          <p className="mt-1 font-medium tabular-nums">{quotes.length}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Open to quotes</p>
          <p className="mt-1 font-medium">
            {purchaseRequisition.status === "open" ? "Yes" : "No"}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Requested items</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="data-table">
            <thead>
              <tr>
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Requested</th>
                <th className="p-3 text-right font-medium">Committed</th>
                <th className="p-3 text-right font-medium">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {purchaseRequisition.lines.map((line) => {
                const hasRemaining = compareQuantities(
                  line.remainingQty,
                  "0",
                ) > 0;

                return (
                  <tr key={line.purchaseRequisitionLineId}>
                    <td className="p-3">
                      <p className="font-medium">
                        {line.itemCode} {line.itemName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {line.unit}
                      </p>
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {formatQuantity(line.requestedQty)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {formatQuantity(line.committedQty)}
                    </td>
                    <td
                      className={
                        hasRemaining
                          ? "p-3 text-right font-medium tabular-nums text-amber-700 dark:text-amber-300"
                          : "p-3 text-right tabular-nums text-muted-foreground"
                      }
                    >
                      {formatQuantity(line.remainingQty)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <SupplierQuoteComparison
        purchaseRequisition={purchaseRequisition}
        quotes={quotes}
        suppliers={suppliers}
        quoteUsage={quoteUsage}
        canManageQuotes={canManageQuotes}
      />

      {canManageQuotes ? (
        <SupplierQuoteForm
          key={quoteToRevise?.quoteId ?? "new"}
          purchaseRequisitionId={purchaseRequisition.purchaseRequisitionId}
          lines={purchaseRequisition.lines}
          suppliers={suppliers}
          quote={quoteToRevise}
        />
      ) : (
        <section className="rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Quotes are read-only</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {purchaseRequisition.status === "open"
              ? "Only Purchasing Staff can record or revise supplier quotes."
              : "This purchase request is no longer open, so its quotes cannot be changed."}
          </p>
        </section>
      )}
    </div>
  );
}
