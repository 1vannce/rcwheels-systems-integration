import type { RequisitionStatus } from "./requisition.dto";

/** One RF line on the printable requisition form. */
export type RequisitionPrintLine = {
  requisitionLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: string;
  approvedQty: string;
  cancelledQty: string;
};

/** The read-only data the printable Requisition Form renders. */
export type RequisitionPrintDto = {
  requisitionId: number;
  rfNumber: string;
  submittedAt: Date;
  submittedByName: string;
  requesterName: string;
  purpose: string;
  deliveryDate: string;
  deliveryLocation: string;
  isUrgent: boolean;
  status: RequisitionStatus;
  lines: RequisitionPrintLine[];
};

/** One dispatch line on the printable acknowledgement receipt. */
export type AcknowledgementReceiptPrintLine = {
  dispatchLineId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  sentQty: string;
  acceptedQty: string;
  returnedQty: string;
};

/** The read-only data the printable Acknowledgement Receipt renders. */
export type AcknowledgementReceiptPrintDto = {
  acknowledgementReceiptId: number;
  arNumber: string;
  requisitionId: number;
  rfNumber: string;
  deliveryPersonnel: string;
  dispatchStatus: string;
  preparedByName: string;
  preparedAt: Date;
  signedByName: string | null;
  signedAt: Date | null;
  lines: AcknowledgementReceiptPrintLine[];
};
