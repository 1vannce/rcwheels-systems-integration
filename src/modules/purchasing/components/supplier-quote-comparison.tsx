import Link from "next/link";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatQuantity } from "@/modules/inventory";

import type {
  PurchaseRequisitionDto,
  SupplierEvaluationDto,
  SupplierQuoteDto,
  SupplierQuoteUsageDto,
} from "../types/purchasing.dto";
import { formatCents, moneyToCents } from "../utils/money.util";
import { acceptanceBadge } from "../utils/supplier-evaluation.util";
import {
  findLowestFullCoverageQuoteIds,
  quoteGrandTotalCents,
  quoteTotalCents,
} from "../utils/supplier-quote.util";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

function formatDate(value: Date | null): string {
  return value ? dateFormat.format(new Date(value)) : "—";
}

function formatText(value: string | null): string {
  return value === null || value.trim().length === 0 ? "—" : value;
}

/**
 * Side-by-side comparison of the latest quote per supplier. A missing quoted
 * line shows a dash, never zero. Older quote versions are hidden; any PO
 * prepared from this supplier's quotes is linked.
 */
export function SupplierQuoteComparison({
  purchaseRequisition,
  quotes,
  suppliers,
  quoteUsage,
  canManageQuotes,
}: {
  purchaseRequisition: PurchaseRequisitionDto;
  quotes: SupplierQuoteDto[];
  suppliers: SupplierEvaluationDto[];
  quoteUsage: SupplierQuoteUsageDto[];
  canManageQuotes: boolean;
}) {
  if (quotes.length === 0) {
    return (
      <EmptyState
        title="No supplier quotes yet"
        description={
          canManageQuotes
            ? "Record the first offer below to compare price, delivery, and reliability."
            : "No supplier offers have been recorded for this purchase request."
        }
      />
    );
  }

  const evaluations = new Map(
    suppliers.map((supplier) => [supplier.supplierId, supplier]),
  );
  const lowestQuoteIds = new Set(
    findLowestFullCoverageQuoteIds(quotes, purchaseRequisition.lines),
  );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Supplier quotes</h2>
          <p className="text-sm text-muted-foreground">
            Latest offer per supplier. Quotes are offers; they do not reserve
            stock.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          {quotes.length} quote{quotes.length === 1 ? "" : "s"} for{" "}
          {purchaseRequisition.lines.length} item
          {purchaseRequisition.lines.length === 1 ? "" : "s"}
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="data-table min-w-full">
          <thead>
            <tr>
              <th className="min-w-48 p-3 text-left align-top font-medium">
                Item
              </th>
              {quotes.map((quote) => {
                const evaluation = evaluations.get(quote.supplierId);
                const badge = acceptanceBadge(
                  evaluation?.acceptanceRatePercent ?? null,
                );
                const usages = quoteUsage.filter(
                  (usage) => usage.supplierId === quote.supplierId,
                );
                const goodsCents = quoteTotalCents(quote.lines);
                const feeCents = moneyToCents(quote.deliveryFee);
                const discountCents = moneyToCents(quote.discount);
                const totalCents = quoteGrandTotalCents(
                  quote.lines,
                  quote.deliveryFee,
                  quote.discount,
                );

                return (
                  <th
                    key={quote.quoteId}
                    className="min-w-64 p-3 text-left align-top font-medium"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{quote.supplierName}</p>
                        <span className="text-xs font-normal text-muted-foreground">
                          v{quote.versionNo}
                        </span>
                      </div>

                      {lowestQuoteIds.has(quote.quoteId) && (
                        <StatusBadge tone="done">
                          Lowest total, full coverage
                        </StatusBadge>
                      )}

                      {usages.length > 0 && (
                        <p className="text-xs font-normal text-muted-foreground">
                          Used in{" "}
                          {usages.map((usage, index) => (
                            <span
                              key={`${usage.purchaseOrderId}-${usage.versionNo}`}
                            >
                              {index > 0 ? ", " : ""}
                              <Link
                                href={`/purchasing/orders/${usage.purchaseOrderId}`}
                                className="text-primary underline-offset-4 hover:underline"
                              >
                                PO #{usage.purchaseOrderId} v{usage.versionNo}
                              </Link>{" "}
                              (quote v{usage.quoteVersionNo})
                            </span>
                          ))}
                        </p>
                      )}

                      <p className="text-xs font-normal text-muted-foreground">
                        Goods {formatCents(goodsCents)} · Delivery{" "}
                        {formatCents(feeCents)} · Discount{" "}
                        {formatCents(discountCents)}
                      </p>
                      <p className="text-sm font-semibold tabular-nums">
                        Total {formatCents(totalCents)}
                      </p>
                      <p className="text-xs font-normal text-muted-foreground">
                        Lead time{" "}
                        {quote.leadTimeDays === null
                          ? "—"
                          : `${quote.leadTimeDays} day${quote.leadTimeDays === 1 ? "" : "s"}`}{" "}
                        · Expected {formatDate(quote.expectedDeliveryDate)}
                      </p>
                      <p className="text-xs font-normal text-muted-foreground">
                        Terms: {formatText(quote.deliveryTerms)}
                      </p>
                      <p className="text-xs font-normal text-muted-foreground">
                        Availability: {formatText(quote.availabilityNote)}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={badge.tone}>
                          {badge.label}
                        </StatusBadge>
                        <span className="text-xs font-normal text-muted-foreground">
                          {evaluation
                            ? `${evaluation.openDiscrepancyCount} open SDR${evaluation.openDiscrepancyCount === 1 ? "" : "s"} · ${evaluation.openOrderCount} open PO${evaluation.openOrderCount === 1 ? "" : "s"}`
                            : "No supplier metrics"}
                        </span>
                      </div>

                      {evaluation?.lastReceivedAt && (
                        <p className="text-xs font-normal text-muted-foreground">
                          Last receipt {formatDate(evaluation.lastReceivedAt)}
                        </p>
                      )}

                      {canManageQuotes && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            nativeButton={false}
                            size="sm"
                            render={
                              <Link
                                href={`/purchasing/orders?purchaseRequisitionId=${purchaseRequisition.purchaseRequisitionId}&quoteId=${quote.quoteId}`}
                              />
                            }
                          >
                            Prepare PO
                          </Button>
                          <Button
                            nativeButton={false}
                            size="sm"
                            variant="outline"
                            render={
                              <Link
                                href={`/purchasing/requisitions/${purchaseRequisition.purchaseRequisitionId}?revise=${quote.quoteId}`}
                              />
                            }
                          >
                            Revise
                          </Button>
                        </div>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {purchaseRequisition.lines.map((line) => (
              <tr key={line.purchaseRequisitionLineId}>
                <td className="p-3 align-top">
                  <p className="font-medium">
                    {line.itemCode} {line.itemName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Requested {formatQuantity(line.requestedQty)} {line.unit} ·
                    Remaining {formatQuantity(line.remainingQty)}
                  </p>
                </td>
                {quotes.map((quote) => {
                  const quoted = quote.lines.find(
                    (entry) =>
                      entry.purchaseRequisitionLineId ===
                      line.purchaseRequisitionLineId,
                  );

                  return (
                    <td key={quote.quoteId} className="p-3 align-top">
                      {quoted ? (
                        <div>
                          <p className="font-medium tabular-nums">
                            {formatCents(moneyToCents(quoted.unitPrice))}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            qty {formatQuantity(quoted.quotedQty)} {line.unit}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="p-3 text-right font-medium">Goods total</td>
              {quotes.map((quote) => (
                <td
                  key={quote.quoteId}
                  className="p-3 text-right tabular-nums"
                >
                  {formatCents(quoteTotalCents(quote.lines))}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-3 text-right font-medium">Delivery fee</td>
              {quotes.map((quote) => (
                <td
                  key={quote.quoteId}
                  className="p-3 text-right tabular-nums"
                >
                  {formatCents(moneyToCents(quote.deliveryFee))}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-3 text-right font-medium">Discount</td>
              {quotes.map((quote) => (
                <td
                  key={quote.quoteId}
                  className="p-3 text-right tabular-nums"
                >
                  {formatCents(moneyToCents(quote.discount))}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-3 text-right font-semibold">Grand total</td>
              {quotes.map((quote) => (
                <td
                  key={quote.quoteId}
                  className="p-3 text-right font-semibold tabular-nums"
                >
                  {formatCents(
                    quoteGrandTotalCents(
                      quote.lines,
                      quote.deliveryFee,
                      quote.discount,
                    ),
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-3 text-right font-medium">Lines quoted</td>
              {quotes.map((quote) => (
                <td
                  key={quote.quoteId}
                  className="p-3 text-right text-muted-foreground tabular-nums"
                >
                  {quote.lines.length} of {purchaseRequisition.lines.length}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
