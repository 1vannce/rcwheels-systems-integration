import "server-only";

import type { AppRole, AppScreen } from "../types/role.type";

const sharedScreens: readonly AppScreen[] = [
  "dashboard",
  "notifications",
  "request-timeline",
  // Read-only cross-module views; each page filters rows for the viewer.
  "shared-forms-register",
  "shared-exceptions",
  "shared-requisitions-in-flight",
];

const roleScreenMap: Record<AppRole, readonly AppScreen[]> = {
  requester: [
    ...sharedScreens,
    "requisition-new-rf",
    "requisition-my-requests",
    "delivery-acceptance-and-ar-signing",
    "delivery-rdr",
  ],
  requisition_approver: [
    ...sharedScreens,
    "requisition-approval-queue",
    "requisition-rejected-reviews",
    "requisition-all",
    "requisition-completed",
    // Decides replacement or cancellation on an RDR (BR-DL-10).
    "delivery-rdr",
  ],
  inventory_custodian: [
    ...sharedScreens,
    "requisition-all",
    "inventory-item-list",
    "inventory-stock-detail-and-movements",
    "inventory-issue-queue",
    "inventory-ar-preparation",
    "inventory-dispatch",
    "inventory-adjustments",
    "inventory-sales-deductions",
    "inventory-low-stock-review",
    "delivery-receiving-queue",
    "delivery-receipt-inspection",
    "delivery-sdr",
    "delivery-return-inspection",
  ],
  inventory_manager: [
    ...sharedScreens,
    "requisition-all",
    "inventory-item-list",
    "inventory-stock-detail-and-movements",
    "inventory-delivery-gate",
    "inventory-adjustments",
    "inventory-low-stock-review",
  ],
  purchasing_staff: [
    ...sharedScreens,
    "purchasing-supplier-list",
    "purchasing-pr-queue",
    "purchasing-pr-detail",
    "purchasing-po-editor",
    "purchasing-open-po-follow-up",
    // Agrees the supplier action on an SDR (BR-SR-08).
    "delivery-sdr",
  ],
  accounting_associate: [
    ...sharedScreens,
    "purchasing-accounting-review",
    "purchasing-open-po-follow-up",
  ],
  delivery_operations: [
    ...sharedScreens,
    "delivery-receiving-queue",
    "delivery-internal-delivery-queue",
    "delivery-acceptance-and-ar-signing",
    "delivery-return-inspection",
  ],
  system_administrator: ["login", ...sharedScreens],
};

roleScreenMap.system_administrator = [...new Set(Object.values(roleScreenMap).flat())];

export function getVisibleScreensForRole(role: AppRole): readonly AppScreen[] {
  return roleScreenMap[role];
}

export function roleCanAccessScreen(role: AppRole, screen: AppScreen): boolean {
  return roleScreenMap[role].includes(screen);
}
