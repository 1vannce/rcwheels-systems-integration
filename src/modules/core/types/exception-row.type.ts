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

/** Human labels for the exception categories. */
export const exceptionCategoryLabels: Record<ExceptionCategory, string> = {
  low_stock: "Low stock",
  incomplete_stock_balance: "Incomplete balance",
  pending_stock_adjustment: "Pending count",
  open_supplier_discrepancy: "Open SDR",
  requester_discrepancy_pending: "RDR pending",
  return_awaiting_inspection: "Return awaiting inspection",
  purchase_order_pending_accounting: "PO pending Accounting",
  purchase_requisition_uncovered_demand: "PR uncovered demand",
};

export const exceptionSeverities = ["high", "medium", "low"] as const;

export type ExceptionSeverity = (typeof exceptionSeverities)[number];

export const exceptionSeverityLabels: Record<ExceptionSeverity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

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
