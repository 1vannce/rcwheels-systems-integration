import type {
  InternalDiscrepancyStatus,
  ReturnLineDetail,
  ReturnStatus,
} from "./delivery.type";
import type { SupplierDiscrepancyStatus } from "./supplier-discrepancy.type";

/** The agreed supplier commitment shown on a printable SDR. */
export type SupplierDiscrepancyPrintCommitment = {
  agreedAction: string;
  committedQty: string;
  expectedDeliveryDate: Date;
  status: "open" | "fulfilled";
};

/**
 * The read-only data the printable Supplier Discrepancy Report renders. The
 * free-text problem and internal notes stay off this sheet for linked readers;
 * only the identifying summary and the agreed action are shown.
 */
export type SupplierDiscrepancyPrintDto = {
  supplierDiscrepancyId: number;
  sdrNumber: string;
  purchaseOrderId: number;
  poNumber: string;
  supplierName: string;
  itemCode: string;
  itemName: string;
  unit: string;
  affectedQty: string;
  outstandingQty: string;
  status: SupplierDiscrepancyStatus;
  reportedByName: string;
  reportedAt: Date;
  resolutionAction: string | null;
  commitment: SupplierDiscrepancyPrintCommitment | null;
};

/**
 * The read-only data the printable Requester Discrepancy Report renders.
 * `problem` is null when the viewer only reaches the RDR through a linked
 * PR/PO rather than the request itself.
 */
export type RequesterDiscrepancyPrintDto = {
  internalDiscrepancyId: number;
  rdrNumber: string;
  requisitionId: number;
  rfNumber: string;
  requesterName: string;
  itemCode: string;
  itemName: string;
  unit: string;
  affectedQty: string;
  returnedQty: string;
  status: InternalDiscrepancyStatus;
  reportedByName: string;
  reportedAt: Date;
  resolutionAction: string | null;
  problem: string | null;
};

/**
 * The read-only data the printable Item Return renders. `problem` and
 * `resolutionAction` are null when the viewer only reaches the return through
 * a linked PR/PO rather than the request itself.
 */
export type ReturnPrintDto = {
  returnId: number;
  returnNumber: string;
  returnedAt: Date;
  status: ReturnStatus;
  receivedByName: string;
  internalDiscrepancyId: number;
  rdrNumber: string;
  rdrStatus: InternalDiscrepancyStatus;
  requisitionId: number;
  rfNumber: string;
  requesterName: string;
  problem: string | null;
  resolutionAction: string | null;
  lines: ReturnLineDetail[];
};
