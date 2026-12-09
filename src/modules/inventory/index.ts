// Public API of the inventory module: export services and types only.
export {
  approveAdjustment,
  listAdjustments,
  rejectAdjustment,
  requestAdjustment,
} from "./services/adjustment.service";
export {
  createItem,
  getItemStockDetail,
  listItemsWithStock,
  updateReorderPoint,
} from "./services/item.service";
export {
  listInventoryExceptionRowsService,
  listInventoryFormRowsService,
} from "./services/inventory.form-rows.service";
export { listLowStockItems } from "./services/low-stock.service";
// Purchasing calls this inside its own transaction when raising a reorder PR.
export { lockReorderState } from "./services/reorder.service";
export {
  addQuantities,
  compareQuantities,
  formatQuantity,
  isQuantity,
  subtractQuantities,
} from "./services/quantity.service";
export {
  listSalesDeductions,
  recordSalesDeduction,
  reverseSalesDeduction,
  todayInManila,
} from "./services/sales-deduction.service";
export { formatAdjustmentNumber, formatSalesDeductionNumber } from "./utils/form-number.util";
// Stock events. Other modules call these and pass their own transaction.
export {
  acceptDispatchedItems,
  acceptSupplierReceipt,
  dispatchStock,
  dispatchStockLines,
  inspectReturn,
  receiveReturnedItems,
  releaseReservation,
  reserveStock,
  reserveStockForLines,
  returnToSupplier,
} from "./services/stock.service";
export type {
  LowStockItem,
  PurchaseOrderCoverage,
  PurchaseRequisitionCoverage,
  ReorderCoverage,
  ReorderState,
} from "./types/reorder.type";
export type {
  AdjustmentStatus,
  ItemStock,
  MovementType,
  SalesDeduction,
  StockAdjustment,
  StockCondition,
  StockMovement,
} from "./types/stock.type";
export type { ItemCategory } from "./types/item-category.type";
