/** Formats a return number for display and printing. */
export function formatReturnNumber(returnId: number): string {
  return `RT-${String(returnId).padStart(4, "0")}`;
}
