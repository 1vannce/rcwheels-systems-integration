import type {
  PurchaseOrderStatus,
  PurchaseRequisitionReason,
  PurchaseRequisitionStatus,
} from "./purchasing.dto";

/** One PR line on the printable purchase request. */
export type PurchaseRequisitionPrintLine = {
  purchaseRequisitionLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  committedQty: string;
  remainingQty: string;
};

/** The read-only data the printable Purchase Request renders. */
export type PurchaseRequisitionPrintDto = {
  purchaseRequisitionId: number;
  prNumber: string;
  requestedByName: string;
  requestedAt: Date;
  requestReason: PurchaseRequisitionReason;
  status: PurchaseRequisitionStatus;
  sourceRequisitionId: number | null;
  /** The source RF number, so the sheet names the request as the register does. */
  sourceRfNumber: string | null;
  lines: PurchaseRequisitionPrintLine[];
};

/** One PO line on the printable purchase order. */
export type PurchaseOrderPrintLine = {
  purchaseOrderLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  orderedQty: string;
  unitPrice: string;
  lineTotalCents: number;
};

/** The read-only data the printable Purchase Order renders. */
export type PurchaseOrderPrintDto = {
  purchaseOrderId: number;
  poNumber: string;
  supplierName: string;
  supplierContactPerson: string | null;
  supplierContactDetails: string | null;
  supplierAddress: string | null;
  status: PurchaseOrderStatus;
  currentVersion: number;
  preparedByName: string;
  approvedByName: string | null;
  orderedAt: Date | null;
  approvedAt: Date | null;
  deliveryTerms: string | null;
  /** The source RF's delivery location; null for reorder POs. */
  deliveryAddress: string | null;
  /** The source quote's expected delivery date; null without a quote. */
  expectedDeliveryDate: Date | null;
  deliveryFee: string;
  discount: string;
  sourceRequisitionId: number | null;
  /** The source RF number, so the sheet names the request as the register does. */
  sourceRfNumber: string | null;
  lines: PurchaseOrderPrintLine[];
  totalCents: number;
};
