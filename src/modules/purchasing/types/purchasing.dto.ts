// Suppliers, purchase requests (PRs), and the shortfall context shown to the
// Custodian.

/** A supplier the Purchasing Staff may choose for a purchase order. */
export type SupplierDto = {
  supplierId: number;
  supplierName: string;
  contactPerson: string | null;
  contactDetails: string | null;
  address: string | null;
};

/**
 * Supplier profile paired with order, receiving, and discrepancy metrics
 * computed from existing POs, supplier receipts, and SDRs.
 */
export type SupplierEvaluationDto = SupplierDto & {
  totalOrderCount: number;
  openOrderCount: number;
  placedOrCompletedOrderCount: number;
  closedOrderCount: number;
  cancelledOrderCount: number;
  /** Committed spend across approved, placed, partially received, and closed POs. */
  totalCommittedValue: string;
  receiptCount: number;
  deliveredQty: string;
  acceptedQty: string;
  rejectedQty: string;
  /** Acceptance percentage (accepted / delivered * 100), or null when no deliveries exist. */
  acceptanceRatePercent: number | null;
  discrepancyCount: number;
  openDiscrepancyCount: number;
  lastOrderedAt: Date | null;
  lastReceivedAt: Date | null;
};

export const purchaseOrderStatuses = [
  "pending_approval",
  "for_revision",
  "approved",
  "placed",
  "partially_received",
  "closed",
  "cancelled",
] as const;

export type PurchaseOrderStatus = (typeof purchaseOrderStatuses)[number];

/**
 * One item on a supplier quote, joined to the PR line and item it answers.
 * `requestedQty` is read from the PR line so the comparison can show coverage.
 */
export type SupplierQuoteLineDto = {
  quoteLineId: number;
  quoteId: number;
  purchaseRequisitionLineId: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  quotedQty: string;
  unitPrice: string;
};

/** A supplier's offer for one purchase request. Versions are append-only. */
export type SupplierQuoteDto = {
  quoteId: number;
  purchaseRequisitionId: number;
  supplierId: number;
  supplierName: string;
  versionNo: number;
  deliveryTerms: string | null;
  deliveryFee: string;
  discount: string;
  leadTimeDays: number | null;
  expectedDeliveryDate: Date | null;
  availabilityNote: string | null;
  recordedBy: number;
  recordedByName: string;
  recordedAt: Date;
  lines: SupplierQuoteLineDto[];
};

/** A PO version prepared from a quote, shown as the quote's usage. */
export type SupplierQuoteUsageDto = {
  quoteId: number;
  supplierId: number;
  quoteVersionNo: number;
  purchaseOrderId: number;
  versionNo: number;
  status: PurchaseOrderStatus;
};

/** One PR line available to turn into a PO, with its active PO coverage. */
export type PurchaseOrderSourceLineDto = {
  purchaseRequisitionLineId: number;
  purchaseRequisitionId: number;
  requisitionLineId: number | null;
  /** Null for a reorder PR. */
  requisitionId: number | null;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  allocatedQty: string;
  remainingQty: string;
};

/** One line on a purchase order. */
export type PurchaseOrderLineDto = {
  purchaseOrderLineId: number;
  purchaseOrderId: number;
  purchaseRequisitionId: number;
  purchaseRequisitionLineId: number;
  requisitionLineId: number | null;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  orderedQty: string;
  unitPrice: string;
  cancelledQty: string;
  /** Accepted quantity from supplier receipts. */
  acceptedQty: string;
  /** Ordered minus cancelled and accepted, clamped at zero. */
  outstandingQty: string;
};

/** A PO as Supplier Receiving sees it: header status and each line's balance. */
export type PurchaseOrderForReceivingDto = {
  purchaseOrderId: number;
  status: PurchaseOrderStatus;
  cancelledAt: Date | null;
  lines: PurchaseOrderLineDto[];
};

/** One immutable PO version snapshot. */
export type PurchaseOrderRevisionDto = {
  revisionId: number;
  purchaseOrderId: number;
  versionNo: number;
  changedBy: number;
  changedByName: string;
  reviewedBy: number | null;
  reviewedByName: string | null;
  budgetOk: boolean | null;
  reviewReason: string | null;
  snapshot: string;
  sourceQuoteId: number | null;
  createdAt: Date;
  reviewedAt: Date | null;
};

/** A PO header with its lines, as the purchasing screens render it. */
export type PurchaseOrderDto = {
  purchaseOrderId: number;
  supplierId: number;
  supplierName: string;
  preparedBy: number;
  preparedByName: string;
  approvedBy: number | null;
  approvedByName: string | null;
  orderedAt: Date | null;
  approvedAt: Date | null;
  status: PurchaseOrderStatus;
  currentVersion: number;
  deliveryTerms: string | null;
  deliveryFee: string;
  discount: string;
  supplierConfirmedAt: Date | null;
  cancelledBy: number | null;
  cancelledByName: string | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  lines: PurchaseOrderLineDto[];
};

/** A PO with its lines and every stored version. */
export type PurchaseOrderDetailDto = PurchaseOrderDto & {
  revisions: PurchaseOrderRevisionDto[];
};

/** One line in a stored PO snapshot. */
export type PurchaseOrderSnapshotLine = {
  purchaseRequisitionLineId: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  orderedQty: string;
  unitPrice: string;
};

/** The supplier quote frozen into one PO version. */
export type PurchaseOrderSnapshotSourceQuote = {
  quoteId: number;
  supplierId: number;
  versionNo: number;
  deliveryTerms: string | null;
  leadTimeDays: number | null;
  expectedDeliveryDate: string | null;
  lines: {
    purchaseRequisitionLineId: number;
    quotedQty: string;
    unitPrice: string;
  }[];
};

/** The committed content of one PO version. */
export type PurchaseOrderSnapshot = {
  supplier: SupplierDto;
  deliveryTerms: string | null;
  deliveryFee: string;
  discount: string;
  sourceQuote: PurchaseOrderSnapshotSourceQuote | null;
  lines: PurchaseOrderSnapshotLine[];
};

/** One added, removed, or changed line between two PO versions. */
export type PurchaseOrderSnapshotLineChange = {
  purchaseRequisitionLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  change: "added" | "removed" | "changed";
  previousOrderedQty: string | null;
  orderedQty: string | null;
  previousUnitPrice: string | null;
  unitPrice: string | null;
};

/** What changed between the previous and current PO version. */
export type PurchaseOrderSnapshotDiff = {
  supplierChanged: boolean;
  previousSupplierName: string;
  supplierName: string;
  deliveryTermsChanged: boolean;
  previousDeliveryTerms: string | null;
  deliveryTerms: string | null;
  deliveryFeeChanged: boolean;
  previousDeliveryFee: string;
  deliveryFee: string;
  discountChanged: boolean;
  previousDiscount: string;
  discount: string;
  lineChanges: PurchaseOrderSnapshotLineChange[];
  hasChanges: boolean;
};

/** Coverage of one PR line by PO lines, split by whether the PO is committed. */
export type PurchaseRequisitionCoverageLineDto = {
  purchaseRequisitionLineId: number;
  requestedQty: string;
  /** Approved, placed, received, or closed PO quantity. */
  committedQty: string;
  /** Quantity held by POs still waiting for Accounting. */
  draftQty: string;
  remainingQty: string;
};

export const purchaseRequisitionStatuses = ["open", "covered", "cancelled"] as const;

export type PurchaseRequisitionStatus = (typeof purchaseRequisitionStatuses)[number];

export const purchaseRequisitionReasons = ["shortage", "reorder"] as const;

export type PurchaseRequisitionReason = (typeof purchaseRequisitionReasons)[number];

/** One requested item on a purchase requisition. */
export type PurchaseRequisitionLineDto = {
  purchaseRequisitionLineId: number;
  purchaseRequisitionId: number;
  /** Null for a reorder PR, which is not tied to a requisition line. */
  requisitionLineId: number | null;
  /** Null for a reorder PR. */
  requisitionId: number | null;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  /** Approved, placed, received, or closed PO quantity covering this line. */
  committedQty: string;
  /** Quantity still uncovered by committed POs, clamped at zero. */
  remainingQty: string;
};

/** A PR header with its lines, as the purchasing queue renders it. */
export type PurchaseRequisitionDto = {
  purchaseRequisitionId: number;
  requestedBy: number;
  requestedByName: string;
  requestedAt: Date;
  requestReason: PurchaseRequisitionReason;
  status: PurchaseRequisitionStatus;
  /** Latest time this PR returned to open after a balance cancellation. */
  reopenedAt: Date | null;
  /** False while a draft or active PO still needs a decision. */
  canCancel: boolean;
  /** Why cancellation is blocked, or null when it is allowed. */
  cancelBlockedReason: string | null;
  lines: PurchaseRequisitionLineDto[];
};

/** Everything the Purchasing Staff PR quote workspace needs. */
export type PurchaseRequisitionWorkspaceDto = {
  purchaseRequisition: PurchaseRequisitionDto;
  /** Latest quote version per supplier, sorted by supplier name. */
  quotes: SupplierQuoteDto[];
  suppliers: SupplierEvaluationDto[];
  /** PO versions prepared from any quote on this PR. */
  quoteUsage: SupplierQuoteUsageDto[];
  canManageQuotes: boolean;
};

/** The PR header shown above the PO editor. */
export type PurchaseRequisitionSummaryDto = {
  purchaseRequisitionId: number;
  requestedByName: string;
  requestedAt: Date;
  requestReason: PurchaseRequisitionReason;
  status: PurchaseRequisitionStatus;
};

/** An agreed supplier cancellation request that Accounting must act on. */
export type PurchaseOrderSdrCancelRequestDto = {
  supplierDiscrepancyId: number;
  purchaseOrderLineId: number;
  itemCode: string;
  itemName: string;
  affectedQty: string;
  committedQty: string;
  problem: string;
  commitmentStatus: string;
  expectedDeliveryDate: Date;
};

/** Latest supplier offers and the exact quote used by the current PO version. */
export type PurchaseOrderQuoteComparisonDto = {
  /** Latest quote version per supplier on the source PR. */
  quotes: SupplierQuoteDto[];
  /** The quote version the current PO version was prepared from, if any. */
  sourceQuote: SupplierQuoteDto | null;
  /** Evaluation metrics for the suppliers in `quotes` and `sourceQuote`. */
  suppliers: SupplierEvaluationDto[];
};

/** Everything the Accounting review detail needs for one PO. */
export type PurchaseOrderReviewContextDto = {
  order: PurchaseOrderDetailDto;
  supplier: SupplierDto | null;
  sourcePurchaseRequisition: PurchaseRequisitionSummaryDto | null;
  /** Agreed SDR cancel commitments covering this PO's lines. */
  cancelRequests: PurchaseOrderSdrCancelRequestDto[];
  /** Null for version 1, or when a snapshot cannot be read. */
  versionDiff: PurchaseOrderSnapshotDiff | null;
  /** True when the current version snapshot is missing or malformed. */
  snapshotUnavailable: boolean;
  /** Null when the PO has no source PR. */
  quoteComparison: PurchaseOrderQuoteComparisonDto | null;
};

/** Everything the Purchasing Staff PO form needs for one open PR. */
export type PurchaseOrderFormContextDto = {
  purchaseRequisition: PurchaseRequisitionSummaryDto;
  lines: PurchaseOrderSourceLineDto[];
  suppliers: SupplierDto[];
  /** Set when the form was opened from a supplier quote. */
  quote: PurchaseOrderQuotePrefillDto | null;
};

/** The quote values copied into the PO form when preparing from an offer. */
export type PurchaseOrderQuotePrefillDto = {
  quoteId: number;
  versionNo: number;
  supplierId: number;
  deliveryTerms: string | null;
  deliveryFee: string;
  discount: string;
  lines: {
    purchaseRequisitionLineId: number;
    orderedQty: string;
    unitPrice: string;
  }[];
};

/** The stored PO plus the source quantities and suppliers for editing. */
export type PurchaseOrderEditContextDto = {
  order: PurchaseOrderDetailDto;
  sourceLines: PurchaseOrderSourceLineDto[];
  suppliers: SupplierDto[];
  /** Latest quote per supplier on the source PR, for loading into the revision. */
  quotes: SupplierQuoteDto[];
  canEdit: boolean;
  canPlace: boolean;
  canDiscard: boolean;
};

/**
 * One requisition line as the Custodian sees it while deciding what to buy.
 *
 * - `needQty` is the line's still-unreserved need.
 * - `allocatedPoQty` is what approved or placed POs already cover.
 * - `uncoveredQty` is the amount a new PR may request.
 */
export type PurchaseRequestLineContextDto = {
  requisitionLineId: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  needQty: string;
  allocatedPoQty: string;
  uncoveredQty: string;
  availableQty: string;
  openPurchaseRequisitionId: number | null;
};

/** Everything the requisition detail page needs to offer the PR form. */
export type PurchaseRequestContextDto = {
  canCreate: boolean;
  /** The first open PR that already covers part of this request. */
  openPurchaseRequisition: {
    purchaseRequisitionId: number;
    requestedAt: Date;
    status: PurchaseRequisitionStatus;
  } | null;
  lines: PurchaseRequestLineContextDto[];
};
