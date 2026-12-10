import "server-only";

import { and, asc, eq, ne, sql } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrders,
  supplierDiscrepancies,
  supplierReceiptLines,
  supplierReceipts,
  suppliers,
} from "@/db/schema";

import type { PurchaseOrderStatus, SupplierDto } from "../types/purchasing.dto";

const supplierColumns = {
  supplierId: suppliers.supplierId,
  supplierName: suppliers.supplierName,
  contactPerson: suppliers.contactPerson,
  contactDetails: suppliers.contactDetails,
  address: suppliers.address,
};

export type SupplierInputRow = {
  supplierName: string;
  contactPerson: string | null;
  contactDetails: string | null;
  address: string | null;
};

/** Every supplier in name order, for the purchase-order form and directory. */
export async function findSuppliers(tx: Tx): Promise<SupplierDto[]> {
  return tx.select(supplierColumns).from(suppliers).orderBy(asc(suppliers.supplierName));
}

/** One supplier by ID, or null when it no longer exists. */
export async function findSupplierById(tx: Tx, supplierId: number): Promise<SupplierDto | null> {
  const [row] = await tx
    .select(supplierColumns)
    .from(suppliers)
    .where(eq(suppliers.supplierId, supplierId));

  return row ?? null;
}

/** Looks up a supplier by trimmed name (case-insensitive), optionally skipping one ID. */
export async function findSupplierByNameInsensitive(
  tx: Tx,
  supplierName: string,
  excludeSupplierId?: number,
): Promise<SupplierDto | null> {
  const nameMatches = sql`lower(trim(${suppliers.supplierName})) = lower(${supplierName})`;
  const whereClause =
    excludeSupplierId === undefined
      ? nameMatches
      : and(nameMatches, ne(suppliers.supplierId, excludeSupplierId));

  const [row] = await tx.select(supplierColumns).from(suppliers).where(whereClause).limit(1);

  return row ?? null;
}

/** Creates a supplier record and returns its ID. */
export async function insertSupplier(
  tx: Tx,
  input: SupplierInputRow,
): Promise<{ supplierId: number }> {
  const [created] = await tx
    .insert(suppliers)
    .values(input)
    .returning({ supplierId: suppliers.supplierId });

  return created;
}

/** Updates an existing supplier record, returning null when the row does not exist. */
export async function updateSupplier(
  tx: Tx,
  supplierId: number,
  input: SupplierInputRow,
): Promise<SupplierDto | null> {
  const [updated] = await tx
    .update(suppliers)
    .set(input)
    .where(eq(suppliers.supplierId, supplierId))
    .returning(supplierColumns);

  return updated ?? null;
}

/** Purchase order headers per supplier, for supplier evaluation. */
export async function findSupplierOrderRows(tx: Tx): Promise<
  Array<{
    supplierId: number;
    status: PurchaseOrderStatus;
    deliveryFee: string;
    discount: string;
    orderedAt: Date | null;
  }>
> {
  return tx
    .select({
      supplierId: purchaseOrders.supplierId,
      status: purchaseOrders.status,
      deliveryFee: purchaseOrders.deliveryFee,
      discount: purchaseOrders.discount,
      orderedAt: purchaseOrders.orderedAt,
    })
    .from(purchaseOrders);
}

/** Purchase order line values per supplier, for committed spend evaluation. */
export async function findSupplierOrderLineRows(tx: Tx): Promise<
  Array<{
    supplierId: number;
    status: PurchaseOrderStatus;
    orderedQty: string;
    cancelledQty: string;
    unitPrice: string;
  }>
> {
  return tx
    .select({
      supplierId: purchaseOrders.supplierId,
      status: purchaseOrders.status,
      orderedQty: purchaseOrderLines.orderedQty,
      cancelledQty: purchaseOrderLines.cancelledQty,
      unitPrice: purchaseOrderLines.unitPrice,
    })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseOrders,
      eq(purchaseOrders.purchaseOrderId, purchaseOrderLines.purchaseOrderId),
    );
}

/** Supplier receipt headers per supplier, for delivery count and recency. */
export async function findSupplierReceiptRows(tx: Tx): Promise<
  Array<{
    supplierId: number;
    receivedAt: Date;
  }>
> {
  return tx
    .select({
      supplierId: purchaseOrders.supplierId,
      receivedAt: supplierReceipts.receivedAt,
    })
    .from(supplierReceipts)
    .innerJoin(
      purchaseOrders,
      eq(purchaseOrders.purchaseOrderId, supplierReceipts.purchaseOrderId),
    );
}

/** Inspected receipt line quantities per supplier. */
export async function findSupplierReceiptLineRows(tx: Tx): Promise<
  Array<{
    supplierId: number;
    deliveredQty: string;
    acceptedQty: string;
    rejectedQty: string;
  }>
> {
  return tx
    .select({
      supplierId: purchaseOrders.supplierId,
      deliveredQty: supplierReceiptLines.deliveredQty,
      acceptedQty: supplierReceiptLines.acceptedQty,
      rejectedQty: supplierReceiptLines.rejectedQty,
    })
    .from(supplierReceiptLines)
    .innerJoin(
      supplierReceipts,
      eq(supplierReceipts.supplierReceiptId, supplierReceiptLines.supplierReceiptId),
    )
    .innerJoin(
      purchaseOrders,
      eq(purchaseOrders.purchaseOrderId, supplierReceipts.purchaseOrderId),
    );
}

/** Supplier discrepancy report statuses per supplier. */
export async function findSupplierDiscrepancyRows(tx: Tx): Promise<
  Array<{
    supplierId: number;
    status: "open" | "agreed" | "resolved";
  }>
> {
  return tx
    .select({
      supplierId: purchaseOrders.supplierId,
      status: supplierDiscrepancies.status,
    })
    .from(supplierDiscrepancies)
    .innerJoin(
      purchaseOrderLines,
      eq(purchaseOrderLines.purchaseOrderLineId, supplierDiscrepancies.purchaseOrderLineId),
    )
    .innerJoin(
      purchaseOrders,
      eq(purchaseOrders.purchaseOrderId, purchaseOrderLines.purchaseOrderId),
    );
}
