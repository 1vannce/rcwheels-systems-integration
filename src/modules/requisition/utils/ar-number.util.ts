/** Formats an Acknowledgement Receipt number for display and printing. */
export function formatArNumber(acknowledgementReceiptId: number): string {
  return `AR-${String(acknowledgementReceiptId).padStart(4, "0")}`;
}
