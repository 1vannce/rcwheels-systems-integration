/** Formats a recorded supplier receipt number for display and printing. */
export function formatSupplierReceiptNumber(supplierReceiptId: number): string {
  return `SR-${String(supplierReceiptId).padStart(4, "0")}`;
}
