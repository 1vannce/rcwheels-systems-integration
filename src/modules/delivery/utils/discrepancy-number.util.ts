/** Formats a Supplier Discrepancy Report number for display and printing. */
export function formatSdrNumber(supplierDiscrepancyId: number): string {
  return `SDR-${String(supplierDiscrepancyId).padStart(4, "0")}`;
}

/** Formats a Requester Discrepancy Report number for display and printing. */
export function formatRdrNumber(internalDiscrepancyId: number): string {
  return `RDR-${String(internalDiscrepancyId).padStart(4, "0")}`;
}
