import "server-only";

import type { RoleDashboardConfig } from "../types/dashboard.type";
import type { AppRole } from "../types/role.type";

export const DASHBOARD_BUDGET = {
  maxPrimary: 1,
  maxSecondary: 1,
  maxKpis: 4,
  maxPanels: 2,
  defaultPanelLimit: 5,
} as const;

/**
 * Single source of truth for every role's dashboard header actions, KPI cards,
 * and action panels. Every route and screen here must exist in the app and be
 * permitted for the role in `role-access.service.ts`.
 */
export const dashboardConfigByRole: Record<AppRole, RoleDashboardConfig> = {
  requester: {
    heading: "My Requests Overview",
    primary: {
      label: "New requisition",
      href: "/requisitions/new",
      screen: "requisition-new-rf",
      icon: "file-plus",
    },
    secondary: {
      label: "My requests",
      href: "/requisitions/my-requests",
      screen: "requisition-my-requests",
      icon: "clipboard-list",
    },
    more: [],
    kpis: [
      {
        key: "active",
        label: "Active requests",
        href: "/requisitions/my-requests",
        screen: "requisition-my-requests",
        icon: "clipboard-list",
        accent: "neutral",
      },
      {
        key: "awaiting_stock",
        label: "Awaiting stock",
        href: "/requisitions/my-requests",
        screen: "requisition-my-requests",
        icon: "clock",
        accent: "waiting",
      },
      {
        key: "acceptance",
        label: "Awaiting acceptance",
        href: "/delivery/acceptance",
        screen: "delivery-acceptance-and-ar-signing",
        icon: "truck",
        accent: "review",
      },
      {
        key: "rejected",
        label: "Rejected to review",
        href: "/requisitions/my-requests",
        screen: "requisition-my-requests",
        icon: "alert-triangle",
        accent: "signal",
      },
    ],
    panels: [
      {
        key: "acceptance",
        title: "Awaiting your acceptance",
        viewAllHref: "/delivery/acceptance",
        screen: "delivery-acceptance-and-ar-signing",
        emptyMessage: "No deliveries are waiting for your inspection and signature.",
      },
      {
        key: "rejected",
        title: "Rejected, ready to resubmit",
        viewAllHref: "/requisitions/my-requests",
        screen: "requisition-my-requests",
        emptyMessage: "No rejected requisitions need revision.",
      },
    ],
  },

  requisition_approver: {
    heading: "Pending Approvals Queue",
    primary: {
      label: "Open approval queue",
      href: "/requisitions/approvals",
      screen: "requisition-approval-queue",
      icon: "clipboard-check",
    },
    more: [
      {
        label: "All requisitions",
        href: "/requisitions",
        screen: "requisition-all",
      },
      {
        label: "Completed requests",
        href: "/requisitions/completed",
        screen: "requisition-completed",
      },
    ],
    kpis: [
      {
        key: "pending_approval",
        label: "Pending your approval",
        href: "/requisitions/approvals",
        screen: "requisition-approval-queue",
        icon: "clock",
        accent: "waiting",
      },
      {
        key: "urgent_pending",
        label: "Urgent pending",
        href: "/requisitions/approvals",
        screen: "requisition-approval-queue",
        icon: "alert-triangle",
        accent: "signal",
      },
      {
        key: "ready_to_fulfil",
        label: "Ready to fulfil",
        href: "/requisitions",
        screen: "requisition-all",
        icon: "check-circle",
        accent: "done",
      },
      {
        key: "discrepancy_reviews",
        label: "Discrepancy reviews",
        href: "/delivery/rdr",
        screen: "delivery-rdr",
        icon: "inbox",
        accent: "review",
      },
    ],
    panels: [
      {
        key: "pending_approval",
        title: "Pending your approval",
        viewAllHref: "/requisitions/approvals",
        screen: "requisition-approval-queue",
        emptyMessage: "No requisitions are waiting for your approval.",
      },
      {
        key: "discrepancy_reviews",
        title: "Discrepancy reviews",
        viewAllHref: "/delivery/rdr",
        screen: "delivery-rdr",
        emptyMessage: "No requester discrepancy reports need a decision.",
      },
    ],
  },

  inventory_custodian: {
    heading: "Stock Alerts & Pending Issues",
    primary: {
      label: "Issue stock",
      href: "/inventory/issue-queue",
      screen: "inventory-issue-queue",
      icon: "package",
    },
    secondary: {
      label: "Record receipt",
      href: "/delivery/receiving",
      screen: "delivery-receiving-queue",
      icon: "package-check",
    },
    more: [
      {
        label: "Log sales deduction",
        href: "/inventory/sales-deductions",
        screen: "inventory-sales-deductions",
      },
      {
        label: "Record count variance",
        href: "/inventory/adjustments",
        screen: "inventory-adjustments",
      },
      {
        label: "Return inspection",
        href: "/delivery/return-inspection",
        screen: "delivery-return-inspection",
      },
      {
        label: "Stock inventory",
        href: "/inventory/items",
        screen: "inventory-item-list",
      },
    ],
    kpis: [
      {
        key: "issue_queue",
        label: "Issue queue",
        href: "/inventory/issue-queue",
        screen: "inventory-issue-queue",
        icon: "clipboard-list",
        accent: "waiting",
      },
      {
        key: "ar_prep",
        label: "Ready for AR",
        href: "/inventory/ar-preparation",
        screen: "inventory-ar-preparation",
        icon: "clipboard-check",
        accent: "review",
      },
      {
        key: "ready_to_dispatch",
        label: "Ready to dispatch",
        href: "/inventory/dispatch",
        screen: "inventory-dispatch",
        icon: "truck",
        accent: "done",
      },
      {
        key: "expected_deliveries",
        label: "Expected supplier deliveries",
        href: "/delivery/receiving",
        screen: "delivery-receiving-queue",
        icon: "package-check",
        accent: "neutral",
      },
    ],
    panels: [
      {
        key: "ready_to_dispatch",
        title: "Ready to dispatch",
        viewAllHref: "/inventory/dispatch",
        screen: "inventory-dispatch",
        emptyMessage: "No ARs are set For Delivery and waiting for dispatch.",
      },
      {
        key: "expected_deliveries",
        title: "Expected supplier deliveries",
        viewAllHref: "/delivery/receiving",
        screen: "delivery-receiving-queue",
        emptyMessage: "No placed purchase orders are awaiting supplier delivery.",
      },
    ],
  },

  inventory_manager: {
    heading: "Inventory Control Overview",
    primary: {
      label: "Authorize dispatch",
      href: "/inventory/delivery-gate",
      screen: "inventory-delivery-gate",
      icon: "clipboard-check",
    },
    secondary: {
      label: "Adjustments",
      href: "/inventory/adjustments",
      screen: "inventory-adjustments",
      icon: "package",
    },
    more: [
      {
        label: "Stock inventory",
        href: "/inventory/items",
        screen: "inventory-item-list",
      },
      {
        label: "Low-stock review",
        href: "/inventory/low-stock",
        screen: "inventory-low-stock-review",
      },
      {
        label: "All requisitions",
        href: "/requisitions",
        screen: "requisition-all",
      },
    ],
    kpis: [
      {
        key: "delivery_gate",
        label: "ARs awaiting For Delivery",
        href: "/inventory/delivery-gate",
        screen: "inventory-delivery-gate",
        icon: "truck",
        accent: "review",
      },
      {
        key: "pending_adjustments",
        label: "Adjustment approvals",
        href: "/inventory/adjustments",
        screen: "inventory-adjustments",
        icon: "clock",
        accent: "waiting",
      },
      {
        key: "low_stock",
        label: "Low stock items",
        href: "/inventory/low-stock",
        screen: "inventory-low-stock-review",
        icon: "alert-triangle",
        accent: "signal",
      },
      {
        key: "active_reqs",
        label: "Active requisitions",
        href: "/requisitions",
        screen: "requisition-all",
        icon: "clipboard-list",
        accent: "neutral",
      },
    ],
    panels: [
      {
        key: "delivery_gate",
        title: "ARs awaiting For Delivery",
        viewAllHref: "/inventory/delivery-gate",
        screen: "inventory-delivery-gate",
        emptyMessage: "No prepared ARs are waiting to be set For Delivery.",
      },
      {
        key: "pending_adjustments",
        title: "Adjustment approvals",
        viewAllHref: "/inventory/adjustments",
        screen: "inventory-adjustments",
        emptyMessage: "No stock adjustments are waiting for manager approval.",
      },
    ],
  },

  purchasing_staff: {
    heading: "Purchasing Overview",
    primary: {
      label: "Draft PO",
      href: "/purchasing/requisitions",
      screen: "purchasing-pr-queue",
      icon: "inbox",
    },
    secondary: {
      label: "Follow up supplier",
      href: "/purchasing/open-orders",
      screen: "purchasing-open-po-follow-up",
      icon: "truck",
    },
    more: [
      {
        label: "Purchase orders",
        href: "/purchasing/orders",
        screen: "purchasing-po-editor",
      },
      {
        label: "Supplier directory",
        href: "/purchasing/suppliers",
        screen: "purchasing-supplier-list",
      },
      {
        label: "Supplier discrepancies",
        href: "/delivery/sdr",
        screen: "delivery-sdr",
      },
    ],
    kpis: [
      {
        key: "open_prs",
        label: "Open purchase requisitions",
        href: "/purchasing/requisitions",
        screen: "purchasing-pr-queue",
        icon: "inbox",
        accent: "waiting",
      },
      {
        key: "for_revision",
        label: "POs returned for revision",
        href: "/purchasing/orders",
        screen: "purchasing-po-editor",
        icon: "file-text",
        accent: "signal",
      },
      {
        key: "open_pos",
        label: "Open placed POs",
        href: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
        icon: "truck",
        accent: "done",
      },
      {
        key: "open_sdrs",
        label: "Open SDRs",
        href: "/delivery/sdr",
        screen: "delivery-sdr",
        icon: "alert-triangle",
        accent: "review",
      },
    ],
    panels: [
      {
        key: "open_prs",
        title: "Open purchase requisitions",
        viewAllHref: "/purchasing/requisitions",
        screen: "purchasing-pr-queue",
        emptyMessage: "No open purchase requisitions are waiting for a PO.",
      },
      {
        key: "for_revision",
        title: "POs returned for revision",
        viewAllHref: "/purchasing/orders",
        screen: "purchasing-po-editor",
        emptyMessage: "No purchase orders have been returned for revision.",
      },
    ],
  },

  accounting_associate: {
    heading: "Accounting Overview",
    primary: {
      label: "PO approvals",
      href: "/purchasing/accounting-review",
      screen: "purchasing-accounting-review",
      icon: "clipboard-check",
    },
    more: [
      {
        label: "PO follow-up",
        href: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
      },
    ],
    kpis: [
      {
        key: "pending_po",
        label: "POs awaiting budget approval",
        href: "/purchasing/accounting-review",
        screen: "purchasing-accounting-review",
        icon: "clock",
        accent: "waiting",
      },
      {
        key: "open_pos",
        label: "Open POs",
        href: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
        icon: "file-text",
        accent: "neutral",
      },
      {
        key: "placed_pos",
        label: "Placed with supplier",
        href: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
        icon: "truck",
        accent: "done",
      },
      {
        key: "partial_pos",
        label: "Partially received",
        href: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
        icon: "package-check",
        accent: "review",
      },
    ],
    panels: [
      {
        key: "pending_po",
        title: "POs awaiting budget approval",
        viewAllHref: "/purchasing/accounting-review",
        screen: "purchasing-accounting-review",
        emptyMessage: "No purchase orders are waiting for budget approval.",
      },
      {
        key: "open_pos",
        title: "Open purchase orders",
        viewAllHref: "/purchasing/open-orders",
        screen: "purchasing-open-po-follow-up",
        emptyMessage: "No approved or placed purchase orders are currently open.",
        informational: true,
      },
    ],
  },

  delivery_operations: {
    heading: "Delivery Overview",
    primary: {
      label: "Open delivery queue",
      href: "/delivery/internal",
      screen: "delivery-internal-delivery-queue",
      icon: "truck",
    },
    secondary: {
      label: "Return transfers",
      href: "/delivery/return-inspection",
      screen: "delivery-return-inspection",
      icon: "package-check",
    },
    more: [],
    kpis: [
      {
        key: "out_for_delivery",
        label: "Out for delivery",
        href: "/delivery/internal",
        screen: "delivery-internal-delivery-queue",
        icon: "truck",
        accent: "waiting",
      },
      {
        key: "returns_to_carry",
        label: "Returns to carry back",
        href: "/delivery/return-inspection",
        screen: "delivery-return-inspection",
        icon: "alert-triangle",
        accent: "signal",
      },
      {
        key: "awaiting_signing",
        label: "Awaiting AR signing",
        href: "/delivery/acceptance",
        screen: "delivery-acceptance-and-ar-signing",
        icon: "clipboard-check",
        accent: "review",
      },
      {
        key: "supplier_receiving",
        label: "POs to receive",
        href: "/delivery/receiving",
        screen: "delivery-receiving-queue",
        icon: "package-check",
        accent: "done",
      },
    ],
    panels: [
      {
        key: "out_for_delivery",
        title: "Out for delivery",
        viewAllHref: "/delivery/internal",
        screen: "delivery-internal-delivery-queue",
        emptyMessage: "No internal deliveries are currently out for delivery.",
      },
      {
        key: "returns_to_carry",
        title: "Returns to carry back",
        viewAllHref: "/delivery/return-inspection",
        screen: "delivery-return-inspection",
        emptyMessage: "No rejected items are waiting to be returned to the stockroom.",
      },
    ],
  },

  system_administrator: {
    heading: "System Administration",
    primary: {
      label: "All requisitions",
      href: "/requisitions",
      screen: "requisition-all",
      icon: "clipboard-list",
    },
    more: [
      {
        label: "Pending PO reviews",
        href: "/purchasing/accounting-review",
        screen: "purchasing-accounting-review",
      },
      {
        label: "Stock inventory",
        href: "/inventory/items",
        screen: "inventory-item-list",
      },
      {
        label: "Notifications",
        href: "/notifications",
        screen: "notifications",
      },
    ],
    kpis: [
      {
        key: "active_reqs",
        label: "Active requisitions",
        href: "/requisitions",
        screen: "requisition-all",
        icon: "clipboard-list",
        accent: "neutral",
      },
      {
        key: "pending_pos",
        label: "Pending PO reviews",
        href: "/purchasing/accounting-review",
        screen: "purchasing-accounting-review",
        icon: "clock",
        accent: "review",
      },
      {
        key: "tracked_items",
        label: "Tracked items",
        href: "/inventory/items",
        screen: "inventory-item-list",
        icon: "package",
        accent: "done",
      },
      {
        key: "open_rdrs",
        label: "Open RDRs",
        href: "/delivery/rdr",
        screen: "delivery-rdr",
        icon: "alert-triangle",
        accent: "signal",
      },
    ],
    panels: [
      {
        key: "pending_pos",
        title: "Pending PO reviews",
        viewAllHref: "/purchasing/accounting-review",
        screen: "purchasing-accounting-review",
        emptyMessage: "No purchase orders are waiting for accounting review.",
      },
      {
        key: "latest_audit",
        title: "Latest audit activity",
        viewAllHref: "/requisitions",
        screen: "requisition-all",
        emptyMessage: "No recent audit events recorded.",
        informational: true,
      },
    ],
  },
};

export function getDashboardConfigForRole(role: AppRole): RoleDashboardConfig {
  return dashboardConfigByRole[role];
}
