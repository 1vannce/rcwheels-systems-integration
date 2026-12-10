import { StatusBadge } from "@/components/ui/status-badge";
import { formatQuantity } from "@/modules/inventory";

import type {
  PurchaseOrderDto,
  PurchaseOrderQuoteComparisonDto,
  SupplierEvaluationDto,
  SupplierQuoteDto,
} from "../types/purchasing.dto";
import {
  formatCents,
  lineTotalCents,
  moneyToCents,
  sumCents,
} from "../utils/money.util";
import { acceptanceBadge } from "../utils/supplier-evaluation.util";
import {
  linePriceDeltaCents,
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

function deltaClass(delta: number | null): string {
  if (delta === null || delta === 0) {
    return "p-3 text-right tabular-nums text-muted-foreground";
  }

  return delta > 0
    ? "p-3 text-right font-medium tabular-nums text-amber-700 dark:text-amber-300"
    : "p-3 text-right font-medium tabular-nums text-emerald-700 dark:text-emerald-300";
}

function QuoteCard({
  quote,
  order,
  evaluation,
  isSource,
}: {
  quote: SupplierQuoteDto;
  order: PurchaseOrderDto;
  evaluation: SupplierEvaluationDto | undefined;
  isSource: boolean;
}) {
  const goodsCents = quoteTotalCents(quote.lines);
  const feeCents = moneyToCents(quote.deliveryFee);
  const discountCents = moneyToCents(quote.discount);
  const totalCents = quoteGrandTotalCents(
    quote.lines,
    quote.deliveryFee,
    quote.discount,
  );
  const poGoodsCents = sumCents(
    order.lines.map((line) => lineTotalCents(line.orderedQty, line.unitPrice)),
  );
  const poTotalCents =
    poGoodsCents + moneyToCents(order.deliveryFee) - moneyToCents(order.discount);
  const badge = acceptanceBadge(evaluation?.acceptanceRatePercent ?? null);

  return (
    <section
      className={
        isSource
          ? "rounded-lg border border-primary/40 bg-primary/5 p-4 ring-1 ring-primary/15 sm:p-5"
          : "rounded-lg border bg-card p-4 sm:p-5"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{quote.supplierName}</h3>
            <span className="text-xs text-muted-foreground">
              v{quote.versionNo}
            </span>
            {isSource && <StatusBadge tone="active">PO source</StatusBadge>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Lead time{" "}
            {quote.leadTimeDays === null
              ? "—"
              : `${quote.leadTimeDays} day${quote.leadTimeDays === 1 ? "" : "s"}`}{" "}
            · Expected {formatDate(quote.expectedDeliveryDate)}
          </p>
          <p className="text-xs text-muted-foreground">
            Terms: {formatText(quote.deliveryTerms)}
          </p>
          <p className="text-xs text-muted-foreground">
            Availability: {formatText(quote.availabilityNote)}
          </p>
        </div>
        <table className="text-xs">
          <thead>
            <tr>
              <th className="pr-3 text-left font-medium text-muted-foreground">
                Quote vs PO
              </th>
              <th className="px-3 text-right font-medium text-muted-foreground">
                Quote
              </th>
              <th className="pl-3 text-right font-medium text-foreground">
                PO
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <tr>
              <td className="pr-3 text-left text-muted-foreground">Goods</td>
              <td className="px-3 text-right">{formatCents(goodsCents)}</td>
              <td className="pl-3 text-right font-medium text-foreground">
                {formatCents(poGoodsCents)}
              </td>
            </tr>
            <tr>
              <td className="pr-3 text-left text-muted-foreground">
                Delivery
              </td>
              <td className="px-3 text-right">{formatCents(feeCents)}</td>
              <td className="pl-3 text-right font-medium text-foreground">
                {formatCents(moneyToCents(order.deliveryFee))}
              </td>
            </tr>
            <tr>
              <td className="pr-3 text-left text-muted-foreground">
                Discount
              </td>
              <td className="px-3 text-right">{formatCents(discountCents)}</td>
              <td className="pl-3 text-right font-medium text-foreground">
                {formatCents(moneyToCents(order.discount))}
              </td>
            </tr>
            <tr className="font-semibold">
              <td className="pr-3 text-left">Total</td>
              <td className="px-3 text-right">{formatCents(totalCents)}</td>
              <td className="pl-3 text-right text-foreground">
                {formatCents(poTotalCents)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
        <span className="text-xs text-muted-foreground">
          {evaluation
            ? `${evaluation.openDiscrepancyCount} open SDR${evaluation.openDiscrepancyCount === 1 ? "" : "s"} · ${formatQuantity(evaluation.rejectedQty)} rejected · ${evaluation.openOrderCount} open PO${evaluation.openOrderCount === 1 ? "" : "s"}`
            : "No supplier metrics"}
        </span>
        {evaluation?.lastReceivedAt && (
          <span className="text-xs text-muted-foreground">
            · Last receipt {formatDate(evaluation.lastReceivedAt)}
          </span>
        )}
      </div>

      <div className="mt-3 overflow-x-auto rounded-lg border">
        <table className="data-table">
          <thead>
            <tr>
              <th className="p-3 font-medium">Item</th>
              <th className="p-3 text-right font-medium">Ordered</th>
              <th className="p-3 text-right font-medium">PO price</th>
              <th className="p-3 text-right font-medium">Quote price</th>
              <th className="p-3 text-right font-medium">Delta vs PO</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {order.lines.map((line) => {
              const quoted = quote.lines.find(
                (entry) =>
                  entry.purchaseRequisitionLineId ===
                  line.purchaseRequisitionLineId,
              );
              const delta = quoted
                ? linePriceDeltaCents(line.unitPrice, quoted.unitPrice)
                : null;

              return (
                <tr key={line.purchaseOrderLineId}>
                  <td className="p-3">
                    <span className="font-medium">{line.itemCode}</span>{" "}
                    {line.itemName}{" "}
                    <span className="text-muted-foreground">
                      ({line.unit})
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {formatQuantity(line.orderedQty)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {formatCents(moneyToCents(line.unitPrice))}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {quoted
                      ? formatCents(moneyToCents(quoted.unitPrice))
                      : "—"}
                  </td>
                  <td className={deltaClass(delta)}>
                    {delta === null
                      ? "—"
                      : `${delta > 0 ? "+" : ""}${formatCents(delta)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        Quote lines: {quote.lines.length} of {order.lines.length} PO line
        {order.lines.length === 1 ? "" : "s"}. Delta is the PO unit price minus
        the quoted unit price.
      </p>
    </section>
  );
}

/**
 * Accounting's view of the supplier offers behind a PO. The exact source quote
 * comes first; any other latest offers follow below it.
 */
export function SupplierQuoteReviewComparison({
  order,
  comparison,
}: {
  order: PurchaseOrderDto;
  comparison: PurchaseOrderQuoteComparisonDto;
}) {
  const source = comparison.sourceQuote;
  const others = comparison.quotes.filter(
    (quote) => quote.quoteId !== source?.quoteId,
  );
  const evaluations = new Map(
    comparison.suppliers.map((supplier) => [supplier.supplierId, supplier]),
  );

  if (!source && others.length === 0) {
    return (
      <section className="rounded-lg border bg-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold">Supplier quotes</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          No supplier quotes were recorded for this purchase order’s source
          request.
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">Supplier quote comparison</h2>
        <p className="text-sm text-muted-foreground">
          The PO source quote is shown first. Other latest offers on the same
          purchase request follow below. These are the supplier&apos;s frozen
          quote amounts; the PO&apos;s current amounts are shown in the review
          header and Lines section.
        </p>
      </div>

      {source ? (
        <QuoteCard
          quote={source}
          order={order}
          evaluation={evaluations.get(source.supplierId)}
          isSource
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          This PO was prepared manually; no source quote is linked.
        </p>
      )}

      {others.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-muted-foreground">
            {source ? "Other latest offers" : "Latest offers"}
          </h3>
          {others.map((quote) => (
            <QuoteCard
              key={quote.quoteId}
              quote={quote}
              order={order}
              evaluation={evaluations.get(quote.supplierId)}
              isSource={false}
            />
          ))}
        </div>
      )}
    </section>
  );
}
