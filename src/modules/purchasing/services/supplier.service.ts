import "server-only";

import { db, type Tx } from "@/db";
import {
  BlockedActionError,
  recordAudit,
  runBusinessEvent,
  type AppUser,
} from "@/modules/core";
import { addQuantities, subtractQuantities } from "@/modules/inventory";

import {
  findSupplierById,
  findSupplierByNameInsensitive,
  findSupplierDiscrepancyRows,
  findSupplierOrderLineRows,
  findSupplierOrderRows,
  findSupplierReceiptLineRows,
  findSupplierReceiptRows,
  findSuppliers,
  insertSupplier,
  updateSupplier,
} from "../repositories/supplier.repository";
import type { CreateSupplierDto, UpdateSupplierDto } from "../schemas/supplier.dto";
import type {
  PurchaseOrderStatus,
  SupplierDto,
  SupplierEvaluationDto,
} from "../types/purchasing.dto";
import {
  formatCents,
  lineTotalCents,
  moneyToCents,
  quantityToThousandths,
} from "../utils/money.util";

const ZERO_QTY = "0.000";

const COMMITTED_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "approved",
  "placed",
  "partially_received",
  "closed",
]);

const OPEN_COMMITMENT_STATUSES = new Set<PurchaseOrderStatus>([
  "approved",
  "placed",
  "partially_received",
]);

const PLACED_OR_COMPLETED_STATUSES = new Set<PurchaseOrderStatus>([
  "placed",
  "partially_received",
  "closed",
]);

function blocked(
  action: "supplier.create" | "supplier.update",
  entityId: number,
  message: string,
  details?: Record<string, unknown>,
): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "suppliers",
    entityId,
    action,
    details,
  });
}

function maxDate(current: Date | null, candidate: Date | null): Date | null {
  if (!candidate) {
    return current;
  }

  if (!current) {
    return candidate;
  }

  return candidate.getTime() > current.getTime() ? candidate : current;
}

function acceptanceRatePercent(deliveredQty: string, acceptedQty: string): number | null {
  const deliveredThousandths = quantityToThousandths(deliveredQty);

  if (deliveredThousandths <= 0) {
    return null;
  }

  const acceptedThousandths = quantityToThousandths(acceptedQty);

  return Math.round((acceptedThousandths * 1000) / deliveredThousandths) / 10;
}

/** Suppliers available to the Purchasing Staff when preparing a PO. */
export async function listSuppliersService(): Promise<SupplierDto[]> {
  return findSuppliers(db);
}

/**
 * Suppliers paired with performance metrics computed from purchase orders,
 * supplier receipts, and supplier discrepancy reports. The caller enforces
 * access; the Purchasing directory and the Accounting review share this build.
 */
export async function buildSupplierEvaluations(
  tx: Tx,
): Promise<SupplierEvaluationDto[]> {
  const [supplierRows, orderRows, orderLineRows, receiptRows, receiptLineRows, discrepancyRows] =
    await Promise.all([
      findSuppliers(tx),
      findSupplierOrderRows(tx),
      findSupplierOrderLineRows(tx),
      findSupplierReceiptRows(tx),
      findSupplierReceiptLineRows(tx),
      findSupplierDiscrepancyRows(tx),
    ]);

  const bySupplier = new Map<
    number,
    {
      totalOrderCount: number;
      openOrderCount: number;
      placedOrCompletedOrderCount: number;
      closedOrderCount: number;
      cancelledOrderCount: number;
      committedCents: number;
      discountCents: number;
      receiptCount: number;
      deliveredQty: string;
      acceptedQty: string;
      rejectedQty: string;
      discrepancyCount: number;
      openDiscrepancyCount: number;
      lastOrderedAt: Date | null;
      lastReceivedAt: Date | null;
    }
  >();

  for (const supplier of supplierRows) {
    bySupplier.set(supplier.supplierId, {
      totalOrderCount: 0,
      openOrderCount: 0,
      placedOrCompletedOrderCount: 0,
      closedOrderCount: 0,
      cancelledOrderCount: 0,
      committedCents: 0,
      discountCents: 0,
      receiptCount: 0,
      deliveredQty: ZERO_QTY,
      acceptedQty: ZERO_QTY,
      rejectedQty: ZERO_QTY,
      discrepancyCount: 0,
      openDiscrepancyCount: 0,
      lastOrderedAt: null,
      lastReceivedAt: null,
    });
  }

  for (const order of orderRows) {
    const metrics = bySupplier.get(order.supplierId);

    if (!metrics) {
      continue;
    }

    metrics.totalOrderCount += 1;
    if (OPEN_COMMITMENT_STATUSES.has(order.status)) {
      metrics.openOrderCount += 1;
    }
    if (PLACED_OR_COMPLETED_STATUSES.has(order.status)) {
      metrics.placedOrCompletedOrderCount += 1;
    }
    if (order.status === "closed") {
      metrics.closedOrderCount += 1;
    }
    if (order.status === "cancelled") {
      metrics.cancelledOrderCount += 1;
    }
    metrics.lastOrderedAt = maxDate(metrics.lastOrderedAt, order.orderedAt);

    if (COMMITTED_PO_STATUSES.has(order.status)) {
      metrics.committedCents += moneyToCents(order.deliveryFee);
      metrics.discountCents += moneyToCents(order.discount);
    }
  }

  for (const line of orderLineRows) {
    const metrics = bySupplier.get(line.supplierId);

    if (!metrics || !COMMITTED_PO_STATUSES.has(line.status)) {
      continue;
    }

    const committedQty = subtractQuantities(line.orderedQty, line.cancelledQty);
    metrics.committedCents += lineTotalCents(committedQty, line.unitPrice);
  }

  for (const receipt of receiptRows) {
    const metrics = bySupplier.get(receipt.supplierId);

    if (!metrics) {
      continue;
    }

    metrics.receiptCount += 1;
    metrics.lastReceivedAt = maxDate(metrics.lastReceivedAt, receipt.receivedAt);
  }

  for (const line of receiptLineRows) {
    const metrics = bySupplier.get(line.supplierId);

    if (!metrics) {
      continue;
    }

    metrics.deliveredQty = addQuantities(metrics.deliveredQty, line.deliveredQty);
    metrics.acceptedQty = addQuantities(metrics.acceptedQty, line.acceptedQty);
    metrics.rejectedQty = addQuantities(metrics.rejectedQty, line.rejectedQty);
  }

  for (const discrepancy of discrepancyRows) {
    const metrics = bySupplier.get(discrepancy.supplierId);

    if (!metrics) {
      continue;
    }

    metrics.discrepancyCount += 1;
    if (discrepancy.status !== "resolved") {
      metrics.openDiscrepancyCount += 1;
    }
  }

  return supplierRows.map((supplier) => {
    const metrics = bySupplier.get(supplier.supplierId)!;

    return {
      ...supplier,
      totalOrderCount: metrics.totalOrderCount,
      openOrderCount: metrics.openOrderCount,
      placedOrCompletedOrderCount: metrics.placedOrCompletedOrderCount,
      closedOrderCount: metrics.closedOrderCount,
      cancelledOrderCount: metrics.cancelledOrderCount,
      totalCommittedValue: formatCents(
        Math.max(0, metrics.committedCents - metrics.discountCents),
      ),
      receiptCount: metrics.receiptCount,
      deliveredQty: metrics.deliveredQty,
      acceptedQty: metrics.acceptedQty,
      rejectedQty: metrics.rejectedQty,
      acceptanceRatePercent: acceptanceRatePercent(metrics.deliveredQty, metrics.acceptedQty),
      discrepancyCount: metrics.discrepancyCount,
      openDiscrepancyCount: metrics.openDiscrepancyCount,
      lastOrderedAt: metrics.lastOrderedAt,
      lastReceivedAt: metrics.lastReceivedAt,
    };
  });
}

/** Supplier evaluations for the supplier directory; other roles get none. */
export async function listSupplierEvaluationsService(
  actor: AppUser,
): Promise<SupplierEvaluationDto[]> {
  if (
    actor.role !== "purchasing_staff" &&
    actor.role !== "system_administrator"
  ) {
    return [];
  }

  return buildSupplierEvaluations(db);
}

/** Creates a supplier record. Restricted to Purchasing Staff (BR-PU-04). */
export async function createSupplierService(
  actor: AppUser,
  dto: CreateSupplierDto,
): Promise<{ supplierId: number }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "purchasing_staff") {
      throw blocked(
        "supplier.create",
        0,
        "Only Purchasing Staff can add suppliers.",
        { supplierName: dto.supplierName },
      );
    }

    const existing = await findSupplierByNameInsensitive(tx, dto.supplierName);

    if (existing) {
      throw blocked(
        "supplier.create",
        0,
        `Supplier "${dto.supplierName}" already exists.`,
        { supplierName: dto.supplierName, existingSupplierId: existing.supplierId },
      );
    }

    const { supplierId } = await insertSupplier(tx, {
      supplierName: dto.supplierName,
      contactPerson: dto.contactPerson,
      contactDetails: dto.contactDetails,
      address: dto.address,
    });

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "suppliers",
      entityId: supplierId,
      action: "supplier.create",
      details: {
        supplierName: dto.supplierName,
        contactPerson: dto.contactPerson,
        contactDetails: dto.contactDetails,
        address: dto.address,
      },
    });

    return { supplierId };
  });
}

/** Updates an existing supplier record. Restricted to Purchasing Staff (BR-PU-04). */
export async function updateSupplierService(
  actor: AppUser,
  dto: UpdateSupplierDto,
): Promise<void> {
  await runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "purchasing_staff") {
      throw blocked(
        "supplier.update",
        dto.supplierId,
        "Only Purchasing Staff can edit suppliers.",
      );
    }

    const current = await findSupplierById(tx, dto.supplierId);

    if (!current) {
      throw blocked(
        "supplier.update",
        dto.supplierId,
        "The supplier does not exist.",
      );
    }

    const duplicate = await findSupplierByNameInsensitive(
      tx,
      dto.supplierName,
      dto.supplierId,
    );

    if (duplicate) {
      throw blocked(
        "supplier.update",
        dto.supplierId,
        `Another supplier named "${dto.supplierName}" already exists.`,
        { supplierName: dto.supplierName, existingSupplierId: duplicate.supplierId },
      );
    }

    const nextValues = {
      supplierName: dto.supplierName,
      contactPerson: dto.contactPerson,
      contactDetails: dto.contactDetails,
      address: dto.address,
    };

    await updateSupplier(tx, dto.supplierId, nextValues);

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "suppliers",
      entityId: dto.supplierId,
      action: "supplier.update",
      details: {
        from: {
          supplierName: current.supplierName,
          contactPerson: current.contactPerson,
          contactDetails: current.contactDetails,
          address: current.address,
        },
        to: nextValues,
      },
    });
  });
}
