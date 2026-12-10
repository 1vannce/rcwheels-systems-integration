// Pure helpers for supplier quote totals, price deltas, and the latest offer
// per supplier. Quotes never reserve quantity, so nothing here touches stock
// or coverage.

import type {
  SupplierQuoteDto,
  SupplierQuoteLineDto,
} from "../types/purchasing.dto";
import {
  lineTotalCents,
  moneyToCents,
  quantityToThousandths,
  sumCents,
} from "./money.util";

/** The quote's total in cents, rounded per line like a PO line total. */
export function quoteTotalCents(
  lines: readonly Pick<SupplierQuoteLineDto, "quotedQty" | "unitPrice">[],
): number {
  return sumCents(
    lines.map((line) => lineTotalCents(line.quotedQty, line.unitPrice)),
  );
}

/** Goods plus the quoted delivery fee, minus the discount, in cents. */
export function quoteGrandTotalCents(
  lines: readonly Pick<SupplierQuoteLineDto, "quotedQty" | "unitPrice">[],
  deliveryFee: string,
  discount = "0.00",
): number {
  return quoteTotalCents(lines) + moneyToCents(deliveryFee) - moneyToCents(discount);
}

/**
 * How much the ordered price differs from the quoted price, in cents.
 * Positive means the PO is more expensive than the quote.
 */
export function linePriceDeltaCents(
  orderedUnitPrice: string,
  quotedUnitPrice: string,
): number {
  return moneyToCents(orderedUnitPrice) - moneyToCents(quotedUnitPrice);
}

/**
 * Keeps the highest version for each supplier and sorts by supplier name.
 * Input order does not matter; the original array is not mutated.
 */
export function groupLatestQuotes<
  T extends Pick<SupplierQuoteDto, "supplierId" | "supplierName" | "versionNo">,
>(quotes: readonly T[]): T[] {
  const latest = new Map<number, T>();

  for (const quote of quotes) {
    const current = latest.get(quote.supplierId);

    if (!current || quote.versionNo > current.versionNo) {
      latest.set(quote.supplierId, quote);
    }
  }

  return [...latest.values()].sort(
    (a, b) =>
      a.supplierName.localeCompare(b.supplierName) ||
      a.supplierId - b.supplierId,
  );
}

/**
 * The quote IDs with the lowest grand total among offers that cover every PR
 * line at its remaining quantity. A partial offer is never "cheapest", because
 * its total covers fewer goods. Ties return every lowest ID in ascending order.
 */
export function findLowestFullCoverageQuoteIds(
  quotes: readonly {
    quoteId: number;
    deliveryFee: string;
    discount: string;
    lines: readonly Pick<
      SupplierQuoteLineDto,
      "purchaseRequisitionLineId" | "quotedQty" | "unitPrice"
    >[];
  }[],
  requisitionLines: readonly {
    purchaseRequisitionLineId: number;
    remainingQty: string;
  }[],
): number[] {
  const requiredLines = requisitionLines.filter((line) => {
    try {
      return quantityToThousandths(line.remainingQty) > 0;
    } catch {
      return false;
    }
  });

  if (quotes.length === 0 || requiredLines.length === 0) {
    return [];
  }

  const eligible: { quoteId: number; totalCents: number }[] = [];

  for (const quote of quotes) {
    const linesById = new Map(
      quote.lines.map((line) => [line.purchaseRequisitionLineId, line]),
    );

    const coversEveryLine = requiredLines.every((required) => {
      const quoted = linesById.get(required.purchaseRequisitionLineId);

      if (!quoted) {
        return false;
      }

      try {
        return (
          quantityToThousandths(quoted.quotedQty) >=
          quantityToThousandths(required.remainingQty)
        );
      } catch {
        return false;
      }
    });

    if (coversEveryLine) {
      eligible.push({
        quoteId: quote.quoteId,
        totalCents: quoteGrandTotalCents(
          quote.lines,
          quote.deliveryFee,
          quote.discount,
        ),
      });
    }
  }

  if (eligible.length === 0) {
    return [];
  }

  const lowest = Math.min(...eligible.map((entry) => entry.totalCents));

  return eligible
    .filter((entry) => entry.totalCents === lowest)
    .map((entry) => entry.quoteId)
    .sort((a, b) => a - b);
}
