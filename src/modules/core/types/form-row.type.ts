import type { AppRole } from "./role.type";

/** Every official form the register lists, one value per source table. */
export const formTypes = [
  "requisition",
  "purchase_requisition",
  "purchase_order",
  "supplier_receipt",
  "acknowledgement_receipt",
  "supplier_discrepancy",
  "internal_discrepancy",
  "return",
  "stock_adjustment",
  "sales_deduction",
] as const;

export type FormType = (typeof formTypes)[number];

/** Human labels for the source table behind each form. */
export const formTypeLabels: Record<FormType, string> = {
  requisition: "Requisition",
  purchase_requisition: "Purchase Request",
  purchase_order: "Purchase Order",
  supplier_receipt: "Supplier Receipt",
  acknowledgement_receipt: "Acknowledgement Receipt",
  supplier_discrepancy: "Supplier Discrepancy",
  internal_discrepancy: "Requester Discrepancy",
  return: "Return",
  stock_adjustment: "Stock Adjustment",
  sales_deduction: "Sales Deduction",
};

export const formModules = ["Requisition", "Inventory", "Purchasing", "Delivery"] as const;

export type FormModule = (typeof formModules)[number];

export type FormStatusTone = "waiting" | "active" | "review" | "done" | "closed";

/**
 * One form as a read-only row: the register, related-forms tables, and
 * dashboard counts all use this shape. Module row services build it already
 * filtered for the viewer.
 */
export type FormRow = {
  /** Stable row identity: `${formType}:${sourceId}`. */
  key: string;
  formType: FormType;
  reference: string;
  title: string;
  module: FormModule;
  sourceReference: string | null;
  sourceHref: string | null;
  ownerName: string;
  /** Users who submitted, prepared, or receive the form; `scope=mine` matches these. */
  participantUserIds: readonly number[];
  occurredAt: Date;
  statusLabel: string;
  statusTone: FormStatusTone;
  quantitySummary: string | null;
  valueCents: number | null;
  /** Canonical page for owners, or the print/read-only sheet for linked readers. */
  href: string | null;
  printHref: string | null;
  waitingForRoles: readonly AppRole[];
  anchorRequisitionId: number | null;
  anchorPurchaseOrderId: number | null;
};
