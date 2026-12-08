/** The exception categories on `/exceptions`, in the order of the role matrix. */
export const exceptionCategories = [
  "low_stock",
  "incomplete_stock_balance",
  "pending_stock_adjustment",
  "open_supplier_discrepancy",
  "requester_discrepancy_pending",
  "return_awaiting_inspection",
  "purchase_order_pending_accounting",
  "purchase_requisition_uncovered_demand",
] as const;

export type ExceptionCategory = (typeof exceptionCategories)[number];

export const exceptionSeverities = ["high", "medium", "low"] as const;

export type ExceptionSeverity = (typeof exceptionSeverities)[number];

/** One record that needs attention, already filtered for the viewer. */
export type ExceptionRow = {
  /** Stable row identity: `${category}:${sourceId}`. */
  key: string;
  category: ExceptionCategory;
  severity: ExceptionSeverity;
  title: string;
  reference: string;
  detail: string;
  ownerName: string;
  occurredAt: Date;
  href: string | null;
  anchorRequisitionId: number | null;
  anchorPurchaseOrderId: number | null;
};
