import type { AppNotification } from "../types/notification.type";

type NotificationLike = Pick<AppNotification, "requisitionId" | "notificationType" | "message">;

type NotificationKind =
  | "shortage"
  | "count"
  | "purchase_requisition"
  | "purchase_order"
  | "supplier_discrepancy"
  | "requisition"
  | "low_stock"
  | "other";

const SHORTAGE_TYPES = new Set(["requisition.stock_shortage", "requisition_awaiting_stock"]);

/** Stock notices about an item at or below its reorder point. */
const LOW_STOCK_REVIEW_TYPES = new Set(["stock.reorder_alert", "stock.low"]);

const REQUISITION_REF = /(?<!Purchase\s+)(?:RF|Request)\s*#(\d+)/i;

/**
 * Decides what a notification is about. The label, the tab and the link all
 * come from this one answer so they cannot disagree.
 *
 * Order: the notification type first, then the recorded requisition id, and
 * message text only for old or generic rows with no useful type. Message text
 * can hold free text (for example the approver's note), so it never overrides
 * a known type or a recorded requisition id.
 */
function classifyNotification(notification: NotificationLike): NotificationKind {
  const type = notification.notificationType ?? "";
  const text = notification.message ?? "";
  const msg = text.toLowerCase();

  if (SHORTAGE_TYPES.has(type)) return "shortage";
  if (type.startsWith("inventory.adjustment") || type.startsWith("adjustment")) return "count";
  if (type.startsWith("purchase_requisition")) return "purchase_requisition";
  if (type.startsWith("purchase_order")) return "purchase_order";
  if (type.startsWith("supplier_discrepancy")) return "supplier_discrepancy";

  if (notification.requisitionId) return "requisition";
  if (type.startsWith("requisition")) return "requisition";
  if (type.startsWith("stock")) return "low_stock";

  // Message fallback, only when the type says nothing.
  if (!type || type === "system.info") {
    if (msg.includes("purchase request") || msg.includes("purchase requisition") || msg.includes("pr #")) {
      return "purchase_requisition";
    }
    if (msg.includes("purchase order") || msg.includes("po #")) return "purchase_order";
    if (
      msg.includes("out-of-stock") ||
      msg.includes("awaiting stock") ||
      msg.includes("no stock available") ||
      msg.includes("restock needed")
    ) {
      return "shortage";
    }
    if (msg.includes("stock count") || msg.includes("adjustment")) return "count";
    if (REQUISITION_REF.test(text)) return "requisition";
    if (msg.includes("low stock")) return "low_stock";
  }

  return "other";
}

/** True if the notification is a stock shortage or awaiting stock alert. */
export function isStockShortageNotification(
  notification: Pick<AppNotification, "notificationType" | "message"> & { requisitionId?: number | null },
): boolean {
  return classifyNotification({ requisitionId: null, ...notification }) === "shortage";
}

/** True if the notification is a stock count or adjustment approval. */
export function isCountApprovalNotification(
  notification: Pick<AppNotification, "notificationType" | "message"> & { requisitionId?: number | null },
): boolean {
  return classifyNotification({ requisitionId: null, ...notification }) === "count";
}

/** Returns the primary action button label for a notification. */
export function getNotificationActionLabel(notification: NotificationLike): string {
  switch (classifyNotification(notification)) {
    case "shortage":
      return "View Shortage";
    case "count":
      return "Review Count";
    case "purchase_requisition":
      if (notification.notificationType === "purchase_requisition_reopened") {
        return "Review demand";
      }
      if (notification.notificationType === "purchase_requisition_cancelled") {
        return "View request";
      }
      return "View PR";
    case "purchase_order":
      return "View PO";
    case "supplier_discrepancy":
      return notification.notificationType === "supplier_discrepancy_cancel_requested"
        ? "Cancel PO Balance"
        : "View SDR";
    case "requisition":
      return "View Request";
    default:
      return "View";
  }
}

/**
 * Resolves the destination URL for a notification so users can click through
 * to the requisition, inventory adjustment, or order.
 */
export function getNotificationHref(notification: NotificationLike): string | null {
  const type = notification.notificationType ?? "";
  const msg = notification.message ?? "";

  switch (classifyNotification(notification)) {
    case "purchase_requisition":
      if (
        type === "purchase_requisition_cancelled" &&
        notification.requisitionId
      ) {
        return `/requisitions/${notification.requisitionId}?from=notifications`;
      }
      return "/purchasing/requisitions";

    case "purchase_order": {
      const poMatch = msg.match(/Purchase order\s*#(\d+)/i) ?? msg.match(/PO\s*#(\d+)/i);
      if (type === "purchase_order_pending_approval") {
        return poMatch ? `/purchasing/accounting-review/${poMatch[1]}` : "/purchasing/accounting-review";
      }
      if (type === "purchase_order_ready_to_receive") {
        return poMatch ? `/delivery/receiving/${poMatch[1]}` : "/delivery/receiving";
      }
      return poMatch ? `/purchasing/orders/${poMatch[1]}` : "/purchasing/orders";
    }

    case "supplier_discrepancy": {
      if (type !== "supplier_discrepancy_cancel_requested") {
        return "/delivery/sdr";
      }

      // Accounting must cancel the balance on the PO, so open it where that form lives.
      const poMatch = msg.match(/Purchase order\s*#(\d+)/i);
      return poMatch ? `/purchasing/accounting-review/${poMatch[1]}` : "/purchasing/open-orders";
    }

    case "count":
      return "/inventory/adjustments";

    case "shortage":
    case "requisition": {
      if (notification.requisitionId) {
        return `/requisitions/${notification.requisitionId}?from=notifications`;
      }
      const reqMatch = msg.match(REQUISITION_REF);
      return reqMatch ? `/requisitions/${reqMatch[1]}?from=notifications` : null;
    }

    case "low_stock":
      // Other stock notices (for example an incomplete balance after a late
      // sales entry) may concern an item that is not low, so they open Items.
      return LOW_STOCK_REVIEW_TYPES.has(type) || !type.startsWith("stock")
        ? "/inventory/low-stock"
        : "/inventory/items";

    default:
      return null;
  }
}
