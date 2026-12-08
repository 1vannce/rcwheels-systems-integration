export const appRoles = [
  "requester",
  "requisition_approver",
  "inventory_custodian",
  "inventory_manager",
  "purchasing_staff",
  "accounting_associate",
  "delivery_operations",
  "system_administrator",
] as const;

export type AppRole = (typeof appRoles)[number];

export const appScreens = [
  "login",
  "dashboard",
  "notifications",
  "request-timeline",
  "shared-forms-register",
  "shared-exceptions",
  "shared-requisitions-in-flight",
  "requisition-new-rf",
  "requisition-my-requests",
  "requisition-approval-queue",
  "requisition-rejected-reviews",
  "requisition-all",
  "requisition-completed",
  "inventory-item-list",
  "inventory-stock-detail-and-movements",
  "inventory-issue-queue",
  "inventory-ar-preparation",
  "inventory-delivery-gate",
  "inventory-dispatch",
  "inventory-adjustments",
  "inventory-sales-deductions",
  "inventory-low-stock-review",
  "purchasing-supplier-list",
  "purchasing-pr-queue",
  "purchasing-pr-detail",
  "purchasing-po-editor",
  "purchasing-accounting-review",
  "purchasing-open-po-follow-up",
  "delivery-receiving-queue",
  "delivery-receipt-inspection",
  "delivery-sdr",
  "delivery-internal-delivery-queue",
  "delivery-acceptance-and-ar-signing",
  "delivery-rdr",
  "delivery-return-inspection",
] as const;

export type AppScreen = (typeof appScreens)[number];

export const roleLabels: Record<AppRole, string> = {
  requester: "Requester",
  requisition_approver: "Requisition Approver",
  inventory_custodian: "Inventory Custodian",
  inventory_manager: "Inventory Control Manager",
  purchasing_staff: "Purchasing Staff",
  accounting_associate: "Accounting Associate",
  delivery_operations: "Delivery Operations",
  system_administrator: "System Administrator",
};
