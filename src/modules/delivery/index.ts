// Public API of the delivery module: export services and types only.

// Internal delivery (Phase 4): acceptance and AR signing, RDRs, and returns.
export {
  acceptDelivery,
  listDeliveriesToAccept,
  listInternalDeliveryQueue,
} from "./services/internal-delivery.service";
export { listDiscrepancies, resolveDiscrepancy } from "./services/discrepancy.service";
export {
  getLinkedSupplierReceiptService,
  getRequesterDiscrepancyPrintService,
  getReturnPrintService,
  getSupplierDiscrepancyPrintService,
  listDeliveryChainRowsForPurchaseOrderService,
  listDeliveryChainRowsService,
  listDeliveryFormRowsService,
} from "./services/delivery.form-rows.service";
export { listExceptionRowsService } from "./services/exceptions.service";
export { listInFlightRowsService } from "./services/in-flight.service";
export {
  inspectReturnLine,
  listReturnLinesToInspect,
  listReturnsToReceive,
  receiveReturn,
} from "./services/return.service";
// Supplier receiving (Phase 6): inspect a delivery against the PO balance.
export {
  listSupplierReceiptsForOrder,
  receiveSupplierDelivery,
} from "./services/supplier-receiving.service";
// Supplier receipt document: read it for printing and sign it once.
export {
  getSupplierReceiptDetailService,
  signSupplierReceiptService,
  supplierReceiptViewRoles,
} from "./services/supplier-receipt-document.service";
export { formatRdrNumber, formatSdrNumber } from "./utils/discrepancy-number.util";
export { formatSupplierReceiptNumber } from "./utils/receipt-number.util";
export { formatReturnNumber } from "./utils/return-number.util";
// Supplier Discrepancy Reports: what was wrong and what the supplier agreed to.
export {
  agreeSupplierDiscrepancy,
  createSupplierDiscrepancy,
  getSupplierDiscrepancy,
  listSupplierDiscrepancies,
  resolveSupplierDiscrepancy,
  updateSupplierDiscrepancy,
} from "./services/supplier-discrepancy.service";
export type {
  SupplierCommitment,
  SupplierCommitmentAction,
  SupplierDiscrepancy,
  SupplierDiscrepancyStatus,
} from "./types/supplier-discrepancy.type";
export type {
  RequesterDiscrepancyPrintDto,
  ReturnPrintDto,
  SupplierDiscrepancyPrintCommitment,
  SupplierDiscrepancyPrintDto,
} from "./types/delivery.print.type";
export type {
  DeliveryLine,
  InternalDiscrepancy,
  InternalDiscrepancyStatus,
  PendingDelivery,
  ReturnInspectionResult,
  ReturnLineDetail,
  ReturnLineToInspect,
  ReturnStatus,
  SupplierReceiptDetail,
  SupplierReceiptLineDetail,
  SupplierReceiptResult,
  SupplierReceiptSummary,
  SupplierReceiptSupplier,
} from "./types/delivery.type";
