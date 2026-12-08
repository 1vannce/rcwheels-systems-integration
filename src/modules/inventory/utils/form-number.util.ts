/** Formats a stock adjustment number for display. */
export function formatAdjustmentNumber(stockAdjustmentId: number): string {
  return `ADJ-${String(stockAdjustmentId).padStart(4, "0")}`;
}

/** Formats a sales deduction number for display. */
export function formatSalesDeductionNumber(salesDeductionId: number): string {
  return `SD-${String(salesDeductionId).padStart(4, "0")}`;
}
