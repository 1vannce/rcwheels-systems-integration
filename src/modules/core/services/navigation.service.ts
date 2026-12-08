import "server-only";

import type { NavigationGroup } from "../types/navigation.type";
import type { AppRole, AppScreen } from "../types/role.type";
import { roleCanAccessScreen } from "./role-access.service";

type ScreenRoute = {
  label: string;
  href: string;
  group: string;
  /** Detail paths owned by this screen, used only to highlight the menu. */
  activePathPrefixes?: string[];
  /** Detail screens are reached from another screen, not from the menu. */
  inMenu?: false;
};

// Screens whose pages exist. The rest open a placeholder until their phase.
const builtScreens: readonly AppScreen[] = [
  "dashboard",
  "notifications",
  "shared-exceptions",
  "shared-forms-register",
  "shared-requisitions-in-flight",
  "requisition-new-rf",
  "requisition-my-requests",
  "requisition-approval-queue",
  "requisition-rejected-reviews",
  "requisition-all",
  "requisition-completed",
  "inventory-item-list",
  "inventory-issue-queue",
  "inventory-ar-preparation",
  "inventory-delivery-gate",
  "inventory-dispatch",
  "inventory-low-stock-review",
  "inventory-adjustments",
  "inventory-sales-deductions",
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
  "admin-users",
];

const screenRoutes: Record<Exclude<AppScreen, "login">, ScreenRoute> = {
  dashboard: { label: "Dashboard", href: "/dashboard", group: "Shared" },
  notifications: {
    label: "Notifications",
    href: "/notifications",
    group: "Shared",
  },
  "shared-forms-register": {
    label: "Forms",
    href: "/forms",
    group: "Shared",
  },
  "shared-exceptions": {
    label: "Exceptions",
    href: "/exceptions",
    group: "Shared",
  },
  "shared-requisitions-in-flight": {
    label: "In flight",
    href: "/in-flight",
    group: "Shared",
  },

  "requisition-new-rf": {
    label: "New requisition",
    href: "/requisitions/new",
    group: "Requisition",
  },
  "requisition-my-requests": {
    label: "My requests",
    href: "/requisitions/my-requests",
    group: "Requisition",
    activePathPrefixes: ["/requisitions/"],
  },
  "requisition-approval-queue": {
    label: "Approval queue",
    href: "/requisitions/approvals",
    group: "Requisition",
  },
  "requisition-rejected-reviews": {
    label: "Rejected reviews",
    href: "/requisitions/rejected",
    group: "Requisition",
  },
  "requisition-all": {
    label: "All requisitions",
    href: "/requisitions",
    group: "Requisition",
  },
  "requisition-completed": {
    label: "Completed request",
    href: "/requisitions/completed",
    group: "Requisition",
  },

  "inventory-item-list": {
    label: "Items",
    href: "/inventory/items",
    group: "Inventory",
  },
  "inventory-stock-detail-and-movements": {
    label: "Stock detail and movements",
    href: "/inventory/items",
    group: "Inventory",
    inMenu: false,
  },
  "inventory-issue-queue": {
    label: "Issue queue",
    href: "/inventory/issue-queue",
    group: "Inventory",
  },
  "inventory-ar-preparation": {
    label: "AR preparation",
    href: "/inventory/ar-preparation",
    group: "Inventory",
  },
  "inventory-delivery-gate": {
    label: "Delivery gate",
    href: "/inventory/delivery-gate",
    group: "Inventory",
  },
  "inventory-dispatch": {
    label: "Dispatch",
    href: "/inventory/dispatch",
    group: "Inventory",
  },
  "inventory-adjustments": {
    label: "Adjustments",
    href: "/inventory/adjustments",
    group: "Inventory",
  },
  "inventory-sales-deductions": {
    label: "Sales deductions",
    href: "/inventory/sales-deductions",
    group: "Inventory",
  },
  "inventory-low-stock-review": {
    label: "Low-stock review",
    href: "/inventory/low-stock",
    group: "Inventory",
  },

  "purchasing-supplier-list": {
    label: "Suppliers",
    href: "/purchasing/suppliers",
    group: "Purchasing",
  },
  "purchasing-pr-queue": {
    label: "PR queue",
    href: "/purchasing/requisitions",
    group: "Purchasing",
    activePathPrefixes: ["/purchasing/requisitions/"],
  },
  "purchasing-pr-detail": {
    label: "Purchase request",
    href: "/purchasing/requisitions",
    group: "Purchasing",
    inMenu: false,
  },
  "purchasing-po-editor": {
    label: "Purchase orders",
    href: "/purchasing/orders",
    group: "Purchasing",
  },
  "purchasing-accounting-review": {
    label: "Accounting review",
    href: "/purchasing/accounting-review",
    group: "Purchasing",
  },
  "purchasing-open-po-follow-up": {
    label: "PO follow-up",
    href: "/purchasing/open-orders",
    group: "Purchasing",
  },

  "delivery-receiving-queue": {
    label: "Receiving queue",
    href: "/delivery/receiving",
    group: "Delivery",
  },
  "delivery-receipt-inspection": {
    label: "Receipt inspection",
    href: "/delivery/receiving",
    group: "Delivery",
    inMenu: false,
  },
  "delivery-sdr": {
    label: "Supplier discrepancies",
    href: "/delivery/sdr",
    group: "Delivery",
  },
  "delivery-internal-delivery-queue": {
    label: "Internal delivery queue",
    href: "/delivery/internal",
    group: "Delivery",
  },
  "delivery-acceptance-and-ar-signing": {
    label: "Acceptance and AR signing",
    href: "/delivery/acceptance",
    group: "Delivery",
  },
  "delivery-rdr": {
    label: "Requester discrepancies",
    href: "/delivery/rdr",
    group: "Delivery",
  },
  "delivery-return-inspection": {
    label: "Return inspection",
    href: "/delivery/return-inspection",
    group: "Delivery",
  },

  "admin-users": {
    label: "Users",
    href: "/admin/users",
    group: "Admin",
  },
};

const menuEntries = (
  Object.entries(screenRoutes) as [Exclude<AppScreen, "login">, ScreenRoute][]
).filter(([, route]) => route.inMenu !== false);

/** The menu for one role: only the screens that role may use, in groups. */
export function getNavigationForRole(role: AppRole): NavigationGroup[] {
  const groups: NavigationGroup[] = [];

  for (const [screen, route] of menuEntries) {
    if (!roleCanAccessScreen(role, screen)) {
      continue;
    }

    let group = groups.find((candidate) => candidate.title === route.group);

    if (!group) {
      group = { title: route.group, items: [] };
      groups.push(group);
    }

    group.items.push({
      screen,
      label: route.label,
      href: route.href,
      activePathPrefixes: route.activePathPrefixes,
      isBuilt: builtScreens.includes(screen),
    });
  }

  return groups;
}

/** The menu screen served at a path, used by the placeholder page. */
export function findScreenByPath(
  path: string,
): { screen: AppScreen; label: string } | null {
  const entry = menuEntries.find(([, route]) => route.href === path);

  return entry ? { screen: entry[0], label: entry[1].label } : null;
}
