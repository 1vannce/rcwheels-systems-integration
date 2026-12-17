import type { Metadata } from "next";

import type { StatusTone } from "@/components/ui/status-badge";
import {
  type AppUser,
  getDashboardConfigForRole,
  listLatestAuditActivity,
  requireScreen,
} from "@/modules/core";
import { RoleDashboard } from "@/modules/core/components/role-dashboard";
import type {
  ActionPanelData,
  ActionPanelRow,
  DashboardKpi,
  DashboardMainTable,
  DashboardOverview,
  DashboardTableRow,
} from "@/modules/core";
import {
  formatRdrNumber,
  formatSdrNumber,
  formatSupplierReceiptNumber,
  listDeliveriesToAccept,
  listDiscrepancies,
  listInternalDeliveryQueue,
  listReturnsToReceive,
  listSupplierDiscrepancies,
} from "@/modules/delivery";
import { compareQuantities, listAdjustments, listItemsWithStock } from "@/modules/inventory";
import {
  formatPoNumber,
  formatPrNumber,
  listOpenPurchaseOrdersService,
  listOpenPurchaseRequisitionsService,
  listPendingPurchaseOrdersService,
  listPurchaseOrdersForReceivingService,
  listPurchaseOrdersService,
  type PurchaseOrderDto,
  type PurchaseOrderStatus,
} from "@/modules/purchasing";
import {
  formatArNumber,
  formatRfNumber,
  listAllRequisitionsService,
  listApprovedForIssueService,
  listMyRequestsService,
  listPendingApprovalsService,
  listReadyForArPreparationService,
  listReadyForDispatchService,
  listWaitingForDeliveryGateService,
  type RequisitionListItemDto,
  type RequisitionStatus,
} from "@/modules/requisition";

export const metadata: Metadata = { title: "Dashboard" };

// The dashboard reads the signed-in user at request time, so navigating here
// waits for that data instead of showing an instant shell.
export const instant = false;

const TABLE_ROW_LIMIT = 6;

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  timeZone: "Asia/Manila",
});

const requisitionStatusLabels: Record<RequisitionStatus, string> = {
  pending_approval: "Pending Approval",
  rejected: "Rejected",
  approved: "Approved",
  awaiting_stock: "Awaiting Stock",
  for_delivery: "For Delivery",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  pending_resolution: "Pending Resolution",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

const requisitionStatusTones: Record<RequisitionStatus, StatusTone> = {
  pending_approval: "waiting",
  awaiting_stock: "waiting",
  pending_resolution: "review",
  approved: "active",
  for_delivery: "active",
  out_for_delivery: "active",
  delivered: "waiting",
  fulfilled: "done",
  rejected: "stopped",
  cancelled: "closed",
};

const poStatusLabels: Record<PurchaseOrderStatus, string> = {
  pending_approval: "Pending Approval",
  for_revision: "For Revision",
  approved: "Approved",
  placed: "Placed",
  partially_received: "Partially Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

const poStatusTones: Record<PurchaseOrderStatus, StatusTone> = {
  pending_approval: "review",
  for_revision: "stopped",
  approved: "active",
  placed: "active",
  partially_received: "waiting",
  closed: "done",
  cancelled: "closed",
};

function formatDateValue(value: Date | string | null | undefined): string {
  if (!value) {
    return "—";
  }

  const date = value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
}

function toRequisitionTableRow(req: RequisitionListItemDto): DashboardTableRow {
  return {
    key: `rf-${req.requisitionId}`,
    code: formatRfNumber(req.requisitionId, req.submittedAt),
    href: `/requisitions/${req.requisitionId}`,
    summary: req.purpose,
    subtext: `${req.lineCount} ${req.lineCount === 1 ? "item" : "items"} · ${req.deliveryLocation}`,
    isUrgent: req.isUrgent,
    statusLabel: requisitionStatusLabels[req.status],
    statusTone: requisitionStatusTones[req.status],
    dateText: formatDateValue(req.deliveryDate),
  };
}

function toRequisitionPanelRow(
  req: RequisitionListItemDto,
  actionLabel: string,
  actionHref?: string,
): ActionPanelRow {
  return {
    key: `rf-${req.requisitionId}`,
    reference: formatRfNumber(req.requisitionId, req.submittedAt),
    href: `/requisitions/${req.requisitionId}`,
    title: `${req.requesterName} — ${req.purpose}`,
    meta: `${req.lineCount} ${req.lineCount === 1 ? "item" : "items"} · Needed ${formatDateValue(req.deliveryDate)}`,
    actionLabel,
    actionHref,
    statusLabel: requisitionStatusLabels[req.status],
    statusTone: requisitionStatusTones[req.status],
    isUrgent: req.isUrgent,
  };
}

function toPurchaseOrderPanelRow(
  po: PurchaseOrderDto,
  hrefBase: string,
  actionLabel: string,
  metaOverride?: string,
): ActionPanelRow {
  return {
    key: `po-${po.purchaseOrderId}`,
    reference: formatPoNumber(po.purchaseOrderId),
    href: `${hrefBase}/${po.purchaseOrderId}`,
    title: po.supplierName,
    meta:
      metaOverride ??
      `${po.lines.length} ${po.lines.length === 1 ? "line" : "lines"} · ${po.preparedByName}`,
    actionLabel,
    statusLabel: poStatusLabels[po.status],
    statusTone: poStatusTones[po.status],
  };
}

type AuditActivityEntry = Awaited<ReturnType<typeof listLatestAuditActivity>>[number];

/**
 * Turns an audit row into a readable panel row: the form number where one
 * exists, a plain-words action, and a link to the record. A blocked attempt
 * with no record (entity ID 0) shows only the record type. Records without
 * their own page link to the forms register.
 */
function toAuditPanelRow(entry: AuditActivityEntry): ActionPanelRow {
  const id = entry.entityId;
  const hasRecord = id > 0;
  const record = (() => {
    switch (entry.entityType) {
      case "requisitions":
        return { label: "Requisition", number: `Requisition #${id}`, href: `/requisitions/${id}` };
      case "purchase_requisitions":
        return {
          label: "Purchase request",
          number: formatPrNumber(id),
          href: `/purchasing/requisitions/${id}`,
        };
      case "purchase_orders":
        return { label: "Purchase order", number: formatPoNumber(id), href: `/purchasing/orders/${id}` };
      case "supplier_receipts":
        return {
          label: "Supplier receipt",
          number: formatSupplierReceiptNumber(id),
          href: `/delivery/receipts/${id}`,
        };
      case "supplier_discrepancies":
        return { label: "Supplier discrepancy", number: formatSdrNumber(id), href: `/delivery/sdr/${id}` };
      case "internal_discrepancies":
        return { label: "Discrepancy", number: formatRdrNumber(id), href: `/delivery/rdr/${id}` };
      case "acknowledgement_receipts":
        return { label: "Acknowledgement receipt", number: formatArNumber(id), href: `/delivery/ars/${id}` };
      case "items":
        return { label: "Item", number: `Item #${id}`, href: `/inventory/items/${id}` };
      case "users":
        return { label: "User", number: `User #${id}`, href: "/admin/users" };
      default:
        return { label: entry.entityType.replaceAll("_", " "), number: `#${id}`, href: "/forms" };
    }
  })();
  const blocked = entry.action.startsWith("blocked:");
  const words = entry.action
    .replace(/^blocked:/, "")
    .replace(/[._:-]+/g, " ")
    .trim();
  const title = blocked ? `Blocked: ${words}` : words.charAt(0).toUpperCase() + words.slice(1);

  return {
    key: `audit-${entry.auditId}`,
    reference: hasRecord ? record.number : record.label,
    href: hasRecord ? record.href : "/forms",
    title,
    meta: `${entry.actorName ?? "System"} · ${formatDateValue(entry.occurredAt)}`,
    actionLabel: "View",
  };
}

function attachKpiValues(
  user: AppUser,
  values: Record<string, number>,
): DashboardKpi[] {
  const config = getDashboardConfigForRole(user.role);

  return config.kpis.map((kpi) => ({
    ...kpi,
    value: values[kpi.key] ?? 0,
  }));
}

function attachPanels(
  user: AppUser,
  panelData: Record<string, { count: number; rows: ActionPanelRow[] }>,
): ActionPanelData[] {
  const config = getDashboardConfigForRole(user.role);

  return config.panels.map((panel) => ({
    ...panel,
    count: panelData[panel.key]?.count ?? 0,
    rows: panelData[panel.key]?.rows ?? [],
  }));
}

async function buildOverviewForUser(user: AppUser): Promise<DashboardOverview> {
  const config = getDashboardConfigForRole(user.role);

  switch (user.role) {
    case "requester": {
      const [myRequests, toAccept] = await Promise.all([
        listMyRequestsService(user),
        listDeliveriesToAccept(user),
      ]);
      const activeCount = myRequests.filter(
        (r) => r.status !== "fulfilled" && r.status !== "cancelled",
      ).length;
      const awaitingStockCount = myRequests.filter((r) => r.status === "awaiting_stock").length;
      const rejectedReqs = myRequests.filter((r) => r.status === "rejected");

      const mainTable: DashboardMainTable = {
        title: "My Recent Requisitions",
        viewAllHref: "/requisitions/my-requests",
        columns: {
          code: "RF Number",
          summary: "Purpose",
          urgencyOrType: "Urgency",
          status: "Status",
          date: "Needed By",
        },
        rows: myRequests.slice(0, TABLE_ROW_LIMIT).map(toRequisitionTableRow),
        emptyMessage: "Submit a new requisition to track approvals and deliveries here.",
      };

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          active: activeCount,
          awaiting_stock: awaitingStockCount,
          acceptance: toAccept.length,
          rejected: rejectedReqs.length,
        }),
        panels: attachPanels(user, {
          acceptance: {
            count: toAccept.length,
            rows: toAccept.map((delivery) => ({
              key: `ar-${delivery.acknowledgementReceiptId}`,
              reference: `AR-${String(delivery.acknowledgementReceiptId).padStart(4, "0")}`,
              href: "/delivery/acceptance",
              title: `${delivery.rfNumber} · ${delivery.deliveryLocation}`,
              meta: `${delivery.lines.length} ${delivery.lines.length === 1 ? "line" : "lines"} · ${delivery.deliveryPersonnel}`,
              actionLabel: "Inspect and sign",
              statusLabel: "Out for Delivery",
              statusTone: "active",
              isUrgent: delivery.isUrgent,
            })),
          },
          rejected: {
            count: rejectedReqs.length,
            rows: rejectedReqs.map((req) => toRequisitionPanelRow(req, "Review")),
          },
        }),
        mainTable,
      };
    }

    case "requisition_approver": {
      const [pendingApprovals, allReqs, rdrs] = await Promise.all([
        listPendingApprovalsService(user),
        listAllRequisitionsService(),
        listDiscrepancies(user),
      ]);
      const urgentPendingCount = pendingApprovals.filter((r) => r.isUrgent).length;
      const readyToFulfilCount = allReqs.filter((r) => r.status === "delivered").length;
      const openRdrs = rdrs.filter((d) => d.status === "pending_resolution");

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          pending_approval: pendingApprovals.length,
          urgent_pending: urgentPendingCount,
          ready_to_fulfil: readyToFulfilCount,
          discrepancy_reviews: openRdrs.length,
        }),
        panels: attachPanels(user, {
          pending_approval: {
            count: pendingApprovals.length,
            rows: pendingApprovals.map((req) =>
              toRequisitionPanelRow(req, "Review and decide"),
            ),
          },
          discrepancy_reviews: {
            count: openRdrs.length,
            rows: openRdrs.map((rdr) => ({
              key: `rdr-${rdr.internalDiscrepancyId}`,
              reference: `RDR-${String(rdr.internalDiscrepancyId).padStart(4, "0")}`,
              href: `/delivery/rdr#rdr-${rdr.internalDiscrepancyId}`,
              title: `${rdr.itemCode} ${rdr.itemName}`,
              meta: `${rdr.rfNumber} · ${rdr.problem}`,
              actionLabel: "Resolve",
              statusLabel: "Pending Resolution",
              statusTone: "review",
            })),
          },
        }),
      };
    }

    case "inventory_custodian": {
      const [issueQueue, arQueue, dispatchQueue, receivingPOs] = await Promise.all([
        listApprovedForIssueService(),
        listReadyForArPreparationService(),
        listReadyForDispatchService(),
        listPurchaseOrdersForReceivingService(user),
      ]);

      const mainTable: DashboardMainTable = {
        title: "Issue queue",
        viewAllHref: "/inventory/issue-queue",
        columns: {
          code: "RF Number",
          summary: "Items",
          urgencyOrType: "Urgency",
          status: "Stock",
          date: "Needed By",
        },
        rows: issueQueue.slice(0, TABLE_ROW_LIMIT).map((req) => {
          const allInStock =
            req.lines.length > 0 &&
            req.lines.every(
              (line) => compareQuantities(line.availableStock, line.unissuedQty) >= 0,
            );
          const itemSummary =
            req.lines.length > 0
              ? req.lines.map((line) => `${line.itemName} ×${line.unissuedQty}`).join(", ")
              : req.purpose;

          return {
            key: `issue-${req.requisitionId}`,
            code: formatRfNumber(req.requisitionId, req.submittedAt),
            href: `/requisitions/${req.requisitionId}`,
            summary: itemSummary,
            subtext: `${req.requesterName} · ${req.deliveryLocation}`,
            isUrgent: req.isUrgent,
            statusLabel: allInStock
              ? "In stock"
              : req.status === "awaiting_stock"
                ? "Partial / Awaiting Stock"
                : "Needs stock check",
            statusTone: allInStock ? "done" : "waiting",
            dateText: formatDateValue(req.deliveryDate),
          };
        }),
        emptyMessage: "No approved requisitions are waiting for stock reservation.",
      };

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          issue_queue: issueQueue.length,
          ar_prep: arQueue.length,
          ready_to_dispatch: dispatchQueue.length,
          expected_deliveries: receivingPOs.length,
        }),
        panels: attachPanels(user, {
          ready_to_dispatch: {
            count: dispatchQueue.length,
            rows: dispatchQueue.map((req) =>
              toRequisitionPanelRow(req, "Dispatch", "/inventory/dispatch"),
            ),
          },
          expected_deliveries: {
            count: receivingPOs.length,
            rows: receivingPOs.map((po) =>
              toPurchaseOrderPanelRow(po, "/delivery/receiving", "Receive"),
            ),
          },
        }),
        mainTable,
      };
    }

    case "inventory_manager": {
      const [deliveryGate, adjustments, items, allReqs] = await Promise.all([
        listWaitingForDeliveryGateService(),
        listAdjustments(),
        listItemsWithStock(),
        listAllRequisitionsService(),
      ]);
      const pendingAdjustments = adjustments.filter((a) => a.status === "pending");
      // Same rule as the low-stock review: a reorder point of zero means none
      // is set, so that item is never low stock (BR-IN-43).
      const lowStockItems = items.filter(
        (i) =>
          compareQuantities(i.reorderPoint, "0") > 0 &&
          compareQuantities(i.available, i.reorderPoint) <= 0,
      );
      const activeReqs = allReqs.filter(
        (r) => r.status !== "fulfilled" && r.status !== "cancelled",
      ).length;

      const mainTable: DashboardMainTable = {
        title: "Low-stock items",
        viewAllHref: "/inventory/low-stock",
        columns: {
          code: "Item Code",
          summary: "Item",
          urgencyOrType: "Unit",
          status: "Stock",
          date: "Available",
        },
        rows: lowStockItems.slice(0, TABLE_ROW_LIMIT).map((item) => {
          const outOfStock = compareQuantities(item.available, "0") <= 0;

          return {
            key: `item-${item.itemId}`,
            code: item.itemCode,
            href: `/inventory/items/${item.itemId}`,
            summary: item.itemName,
            subtext: `${item.specification} · Reorder at ${item.reorderPoint} ${item.unit}`,
            badgeLabel: item.unit,
            statusLabel: outOfStock ? "Out of stock" : "Low stock",
            statusTone: outOfStock ? "stopped" : "waiting",
            dateText: `${item.available} ${item.unit}`,
          };
        }),
        emptyMessage: "All tracked items are above their reorder points.",
      };

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          delivery_gate: deliveryGate.length,
          pending_adjustments: pendingAdjustments.length,
          low_stock: lowStockItems.length,
          active_reqs: activeReqs,
        }),
        panels: attachPanels(user, {
          delivery_gate: {
            count: deliveryGate.length,
            rows: deliveryGate.map((req) =>
              toRequisitionPanelRow(req, "Review", "/inventory/delivery-gate"),
            ),
          },
          pending_adjustments: {
            count: pendingAdjustments.length,
            rows: pendingAdjustments.map((adj) => ({
              key: `adj-${adj.adjustmentId}`,
              reference: `ADJ-${String(adj.adjustmentId).padStart(4, "0")}`,
              href: "/inventory/adjustments",
              title: `${adj.itemCode} ${adj.itemName}`,
              meta: `Recorded ${adj.recordedQty} → Counted ${adj.countedQty} ${adj.unit} · ${adj.reason}`,
              actionLabel: "Decide",
              statusLabel: "Pending",
              statusTone: "waiting",
            })),
          },
        }),
        mainTable,
      };
    }

    case "purchasing_staff": {
      const [openPRs, pos, openPOs, sdrs] = await Promise.all([
        listOpenPurchaseRequisitionsService(),
        listPurchaseOrdersService(user),
        listOpenPurchaseOrdersService(user),
        listSupplierDiscrepancies(user),
      ]);
      const forRevisionPOs = pos.filter((p) => p.status === "for_revision");
      const openSdrs = sdrs.filter((s) => s.status !== "resolved").length;

      const mainTable: DashboardMainTable = {
        title: "PO follow-up",
        viewAllHref: "/purchasing/open-orders",
        columns: {
          code: "PO Number",
          summary: "Supplier",
          urgencyOrType: "Revision",
          status: "Status",
          date: "Ordered",
        },
        rows: openPOs.slice(0, TABLE_ROW_LIMIT).map((po) => ({
          key: `open-po-${po.purchaseOrderId}`,
          code: formatPoNumber(po.purchaseOrderId),
          href: `/purchasing/orders/${po.purchaseOrderId}`,
          summary: po.supplierName,
          subtext: `${po.lines.length} ${po.lines.length === 1 ? "line" : "lines"} · ${po.preparedByName}`,
          badgeLabel: `v${po.currentVersion}`,
          statusLabel: poStatusLabels[po.status],
          statusTone: poStatusTones[po.status],
          dateText: formatDateValue(po.orderedAt ?? po.approvedAt),
        })),
        emptyMessage: "No approved or placed purchase orders are awaiting supplier delivery.",
      };

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          open_prs: openPRs.length,
          for_revision: forRevisionPOs.length,
          open_pos: openPOs.length,
          open_sdrs: openSdrs,
        }),
        panels: attachPanels(user, {
          open_prs: {
            count: openPRs.length,
            rows: openPRs.map((pr) => ({
              key: `pr-${pr.purchaseRequisitionId}`,
              reference: `PR-${String(pr.purchaseRequisitionId).padStart(4, "0")}`,
              href: "/purchasing/requisitions",
              title: `${pr.lines.length} ${pr.lines.length === 1 ? "item" : "items"} requested`,
              meta: `${pr.lines.some((line) => line.requisitionId !== null) ? "Shortage" : "Reorder"} · Requested ${formatDateValue(pr.requestedAt)}`,
              actionLabel: "Draft PO",
              statusLabel: "Open",
              statusTone: "waiting",
            })),
          },
          for_revision: {
            count: forRevisionPOs.length,
            rows: forRevisionPOs.map((po) =>
              toPurchaseOrderPanelRow(
                po,
                "/purchasing/orders",
                "Revise",
                po.cancellationReason
                  ? `Revision note: ${po.cancellationReason}`
                  : `${po.lines.length} ${po.lines.length === 1 ? "line" : "lines"} · v${po.currentVersion}`,
              ),
            ),
          },
        }),
        mainTable,
      };
    }

    case "accounting_associate": {
      const [pendingPOs, openPOs] = await Promise.all([
        listPendingPurchaseOrdersService(user),
        listOpenPurchaseOrdersService(user),
      ]);
      const placedCount = openPOs.filter((p) => p.status === "placed").length;
      const partialCount = openPOs.filter((p) => p.status === "partially_received").length;

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          pending_po: pendingPOs.length,
          open_pos: openPOs.length,
          placed_pos: placedCount,
          partial_pos: partialCount,
        }),
        panels: attachPanels(user, {
          pending_po: {
            count: pendingPOs.length,
            rows: pendingPOs.map((po) =>
              toPurchaseOrderPanelRow(po, "/purchasing/accounting-review", "Budget check"),
            ),
          },
          open_pos: {
            count: openPOs.length,
            rows: openPOs.map((po) =>
              toPurchaseOrderPanelRow(po, "/purchasing/accounting-review", "View"),
            ),
          },
        }),
      };
    }

    case "delivery_operations": {
      const [internalQueue, returnsToReceive, toAccept, receivingPOs] = await Promise.all([
        listInternalDeliveryQueue(),
        listReturnsToReceive(),
        listDeliveriesToAccept(user),
        listPurchaseOrdersForReceivingService(user),
      ]);

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          out_for_delivery: internalQueue.length,
          returns_to_carry: returnsToReceive.length,
          awaiting_signing: toAccept.length,
          supplier_receiving: receivingPOs.length,
        }),
        panels: attachPanels(user, {
          out_for_delivery: {
            count: internalQueue.length,
            rows: internalQueue.map((delivery) => ({
              key: `delivery-${delivery.dispatchId}`,
              reference: delivery.rfNumber,
              href: `/requisitions/${delivery.requisitionId}`,
              title: `${delivery.requesterName} — ${delivery.deliveryLocation}`,
              meta: `${delivery.lines.length} ${delivery.lines.length === 1 ? "line" : "lines"} · ${delivery.deliveryPersonnel}`,
              actionLabel: "Hand over",
              actionHref: "/delivery/internal",
              statusLabel: "Out for Delivery",
              statusTone: "active",
              isUrgent: delivery.isUrgent,
            })),
          },
          returns_to_carry: {
            count: returnsToReceive.length,
            rows: returnsToReceive.map((rdr) => ({
              key: `return-${rdr.internalDiscrepancyId}`,
              reference: `RDR-${String(rdr.internalDiscrepancyId).padStart(4, "0")}`,
              href: "/delivery/return-inspection",
              title: `${rdr.itemCode} ${rdr.itemName}`,
              meta: `${rdr.rfNumber} · ${rdr.problem}`,
              actionLabel: "Deliver to stockroom",
              statusLabel: "Awaiting Return",
              statusTone: "waiting",
            })),
          },
        }),
      };
    }

    case "system_administrator": {
      const [allReqs, pendingPOs, items, rdrs, auditRows] = await Promise.all([
        listAllRequisitionsService(),
        listPendingPurchaseOrdersService(user),
        listItemsWithStock(),
        listDiscrepancies(user),
        listLatestAuditActivity(5),
      ]);
      const activeReqs = allReqs.filter(
        (r) => r.status !== "fulfilled" && r.status !== "cancelled",
      ).length;
      const openRdrs = rdrs.filter((d) => d.status === "pending_resolution").length;

      return {
        heading: config.heading,
        primary: config.primary,
        secondary: config.secondary,
        more: config.more,
        kpis: attachKpiValues(user, {
          active_reqs: activeReqs,
          pending_pos: pendingPOs.length,
          tracked_items: items.length,
          open_rdrs: openRdrs,
        }),
        panels: attachPanels(user, {
          pending_pos: {
            count: pendingPOs.length,
            rows: pendingPOs.map((po) =>
              toPurchaseOrderPanelRow(po, "/purchasing/accounting-review", "Review"),
            ),
          },
          latest_audit: {
            count: auditRows.length,
            rows: auditRows.map(toAuditPanelRow),
          },
        }),
      };
    }
  }
}

export default async function DashboardPage() {
  const user = await requireScreen("dashboard");
  const overview = await buildOverviewForUser(user);

  return <RoleDashboard fullName={user.fullName} overview={overview} />;
}
