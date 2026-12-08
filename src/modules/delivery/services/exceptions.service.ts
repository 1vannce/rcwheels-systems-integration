import "server-only";

import { db } from "@/db";
import type {
  AppRole,
  AppUser,
  ExceptionRow,
  ExceptionSeverity,
} from "@/modules/core";
import {
  addQuantities,
  compareQuantities,
  listInventoryExceptionRowsService,
} from "@/modules/inventory";
import {
  formatPoNumber,
  formatPrNumber,
  listOpenPurchaseRequisitionsService,
  listPurchasingFormRowsService,
} from "@/modules/purchasing";
import { canViewRequisitionsService } from "@/modules/requisition";

import { findSupplierDiscrepancies } from "../repositories/supplier-discrepancy.repository";
import type { SupplierDiscrepancy } from "../types/supplier-discrepancy.type";
import { formatRdrNumber, formatSdrNumber } from "../utils/discrepancy-number.util";
import { formatQuantity } from "../utils/quantity.util";
import { formatReturnNumber } from "../utils/return-number.util";
import { listDiscrepancies } from "./discrepancy.service";
import { listReturnLinesToInspect } from "./return.service";

const LIST_LIMIT = 100;
const ZERO = "0.000";

const SDR_OPEN_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "purchasing_staff",
  "system_administrator",
]);

const RDR_AND_RETURN_ROLES = new Set<AppRole>([
  "requester",
  "requisition_approver",
  "inventory_custodian",
  "inventory_manager",
  "delivery_operations",
  "system_administrator",
]);

const PO_PENDING_ROLES = new Set<AppRole>([
  "accounting_associate",
  "system_administrator",
]);

const PR_UNCOVERED_ROLES = new Set<AppRole>([
  "inventory_custodian",
  "purchasing_staff",
  "system_administrator",
]);

const severityRank: Record<ExceptionSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function sdrRow(sdr: SupplierDiscrepancy): ExceptionRow {
  return {
    key: `open_supplier_discrepancy:${sdr.supplierDiscrepancyId}`,
    category: "open_supplier_discrepancy",
    severity: "high",
    title: `${sdr.supplierName} · ${sdr.itemCode}`,
    reference: formatSdrNumber(sdr.supplierDiscrepancyId),
    detail: `${formatQuantity(sdr.affectedQty)} ${sdr.unit} affected on ${formatPoNumber(
      sdr.purchaseOrderId,
    )}.`,
    ownerName: "Purchasing",
    occurredAt: sdr.reportedAt,
    href: "/delivery/sdr",
    anchorRequisitionId: null,
    anchorPurchaseOrderId: sdr.purchaseOrderId,
  };
}

/**
 * Open SDRs for the stock and purchasing roles; Accounting sees only the
 * agreed cancellations whose PO balance still needs cancelling.
 */
async function sdrExceptions(actor: AppUser): Promise<ExceptionRow[]> {
  const sdrs = await findSupplierDiscrepancies(db, {}, LIST_LIMIT);

  if (actor.role === "accounting_associate") {
    return sdrs
      .filter(
        (sdr) =>
          sdr.status === "agreed" &&
          sdr.commitment?.agreedAction === "cancel" &&
          compareQuantities(sdr.outstandingQty, ZERO) > 0,
      )
      .map(sdrRow);
  }

  return sdrs.filter((sdr) => sdr.status === "open").map(sdrRow);
}

async function rdrExceptions(actor: AppUser): Promise<ExceptionRow[]> {
  const rdrRows = await listDiscrepancies(actor);

  return rdrRows
    .filter((rdr) => rdr.status === "pending_resolution")
    .map((rdr) => ({
      key: `requester_discrepancy_pending:${rdr.internalDiscrepancyId}`,
      category: "requester_discrepancy_pending" as const,
      severity: "high" as const,
      title: `${rdr.itemCode} ${rdr.itemName}`,
      reference: formatRdrNumber(rdr.internalDiscrepancyId),
      detail: `${formatQuantity(rdr.affectedQty)} ${rdr.unit} affected on ${rdr.rfNumber}.`,
      ownerName: "Requisition Approver",
      occurredAt: rdr.reportedAt,
      href: "/delivery/rdr",
      anchorRequisitionId: rdr.requisitionId,
      anchorPurchaseOrderId: null,
    }));
}

async function returnExceptions(actor: AppUser): Promise<ExceptionRow[]> {
  const lines = await listReturnLinesToInspect();
  const visible =
    RDR_AND_RETURN_ROLES.has(actor.role) && actor.role !== "requester" && actor.role !== "requisition_approver"
      ? null
      : await canViewRequisitionsService(
          actor,
          lines.map((line) => line.requisitionId),
        );

  return lines
    .filter((line) => visible === null || visible.has(line.requisitionId))
    .map((line) => ({
      key: `return_awaiting_inspection:${line.returnLineId}`,
      category: "return_awaiting_inspection" as const,
      severity: "medium" as const,
      title: `${line.itemCode} ${line.itemName}`,
      reference: formatReturnNumber(line.returnId),
      detail: `${formatQuantity(line.returnedQty)} ${line.unit} awaiting inspection on ${line.rfNumber}.`,
      ownerName: "Inventory Custodian",
      occurredAt: line.returnedAt,
      href: "/delivery/return-inspection",
      anchorRequisitionId: line.requisitionId,
      anchorPurchaseOrderId: null,
    }));
}

async function poPendingExceptions(actor: AppUser): Promise<ExceptionRow[]> {
  const rows = await listPurchasingFormRowsService(actor);

  return rows
    .filter(
      (row) =>
        row.formType === "purchase_order" &&
        row.statusLabel === "Pending Approval" &&
        row.anchorPurchaseOrderId !== null,
    )
    .map((row) => ({
      key: `purchase_order_pending_accounting:${row.anchorPurchaseOrderId}`,
      category: "purchase_order_pending_accounting" as const,
      severity: "medium" as const,
      title: `${row.reference} awaiting Accounting`,
      reference: row.reference,
      detail: `Prepared by ${row.ownerName}.`,
      ownerName: "Accounting",
      occurredAt: row.occurredAt,
      href: `/purchasing/accounting-review/${row.anchorPurchaseOrderId}`,
      anchorRequisitionId: row.anchorRequisitionId,
      anchorPurchaseOrderId: row.anchorPurchaseOrderId,
    }));
}

async function prUncoveredExceptions(): Promise<ExceptionRow[]> {
  const requests = await listOpenPurchaseRequisitionsService();

  return requests
    .filter((request) =>
      request.lines.some((line) => compareQuantities(line.remainingQty, ZERO) > 0),
    )
    .map((request) => {
      const remaining = request.lines.reduce(
        (total, line) => addQuantities(total, line.remainingQty),
        ZERO,
      );
      const anchorRequisitionId =
        request.lines.find((line) => line.requisitionId !== null)?.requisitionId ?? null;

      return {
        key: `purchase_requisition_uncovered_demand:${request.purchaseRequisitionId}`,
        category: "purchase_requisition_uncovered_demand" as const,
        severity: "medium" as const,
        title: `${formatPrNumber(request.purchaseRequisitionId)} has uncovered demand`,
        reference: formatPrNumber(request.purchaseRequisitionId),
        detail: `${formatQuantity(remaining)} across ${request.lines.length} line${
          request.lines.length === 1 ? "" : "s"
        }.`,
        ownerName: "Purchasing",
        occurredAt: request.requestedAt,
        href: `/purchasing/requisitions/${request.purchaseRequisitionId}`,
        anchorRequisitionId,
        anchorPurchaseOrderId: null,
      };
    });
}

/**
 * The role-filtered exceptions work list. Each category reuses its own
 * module's read service; this composer only chooses which categories the
 * signed-in role may see (FORMS_ACCESS plan section 7.5).
 */
export async function listExceptionRowsService(
  actor: AppUser,
): Promise<ExceptionRow[]> {
  const rows: ExceptionRow[] = [];

  rows.push(...(await listInventoryExceptionRowsService(actor)));

  if (SDR_OPEN_ROLES.has(actor.role) || actor.role === "accounting_associate") {
    rows.push(...(await sdrExceptions(actor)));
  }

  if (RDR_AND_RETURN_ROLES.has(actor.role)) {
    rows.push(...(await rdrExceptions(actor)));
    rows.push(...(await returnExceptions(actor)));
  }

  if (PO_PENDING_ROLES.has(actor.role)) {
    rows.push(...(await poPendingExceptions(actor)));
  }

  if (PR_UNCOVERED_ROLES.has(actor.role)) {
    rows.push(...(await prUncoveredExceptions()));
  }

  return rows.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      b.occurredAt.getTime() - a.occurredAt.getTime() ||
      a.key.localeCompare(b.key),
  );
}
