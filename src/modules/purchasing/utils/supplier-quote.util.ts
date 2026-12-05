// Pure helpers for supplier quote totals, price deltas, and the latest offer
// per supplier. Quotes never reserve quantity, so nothing here touches stock
// or coverage.

import type {
  SupplierQuoteDto,
  SupplierQuoteLineDto,
} from "../types/purchasing.dto";
import { lineTotalCents, moneyToCents, sumCents } from "./money.util";

/** The quote's total in cents, rounded per line like a PO line total. */
export function quoteTotalCents(
  lines: readonly Pick<SupplierQuoteLineDto, "quotedQty" | "unitPrice">[],
): number {
  return sumCents(
    lines.map((line) => lineTotalCents(line.quotedQty, line.unitPrice)),
  );
}

/** Goods plus the quoted delivery fee, in cents. */
export function quoteGrandTotalCents(
  lines: readonly Pick<SupplierQuoteLineDto, "quotedQty" | "unitPrice">[],
  deliveryFee: string,
): number {
  return quoteTotalCents(lines) + moneyToCents(deliveryFee);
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
