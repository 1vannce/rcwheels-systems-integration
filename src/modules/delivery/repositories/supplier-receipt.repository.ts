import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Tx } from "@/db";
import {
  items,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  supplierReceiptLines,
  supplierReceipts,
  suppliers,
  users,
} from "@/db/schema";

import type { SupplierReceiptDetail, SupplierReceiptSummary } from "../types/delivery.type";

// Drizzle queries for supplier receipts only: no business rules, and every
// function takes the caller's transaction.

const signer = alias(users, "supplier_receipt_signer");

/** Records the delivery header against a PO and returns its ID. */
export async function insertSupplierReceipt(
  tx: Tx,
  input: {
    purchaseOrderId: number;
    receivedBy: number;
    deliveryReceiptNo: string;
    invoiceNo: string | null;
    deliveredByName: string | null;
  },
): Promise<number> {
  const [row] = await tx
    .insert(supplierReceipts)
    .values(input)
    .returning({ supplierReceiptId: supplierReceipts.supplierReceiptId });

  return row.supplierReceiptId;
}

/** Records the inspected lines of one receipt, in the given order. */
export async function insertSupplierReceiptLines(
  tx: Tx,
  supplierReceiptId: number,
  lines: readonly {
    purchaseOrderLineId: number;
    deliveredQty: string;
    acceptedQty: string;
    rejectedQty: string;
    inspectionNotes: string | null;
  }[],
): Promise<{ supplierReceiptLineId: number; purchaseOrderLineId: number; acceptedQty: string }[]> {
  if (lines.length === 0) {
    return [];
  }

  return tx
    .insert(supplierReceiptLines)
    .values(lines.map((line) => ({ ...line, supplierReceiptId })))
    .returning({
      supplierReceiptLineId: supplierReceiptLines.supplierReceiptLineId,
      purchaseOrderLineId: supplierReceiptLines.purchaseOrderLineId,
      acceptedQty: supplierReceiptLines.acceptedQty,
    });
}

/** Lists recorded supplier receipts for one purchase order, newest first. */
export async function findSupplierReceiptsByPurchaseOrder(
  tx: Tx,
  purchaseOrderId: number,
): Promise<SupplierReceiptSummary[]> {
  return tx
    .select({
      supplierReceiptId: supplierReceipts.supplierReceiptId,
      purchaseOrderId: supplierReceipts.purchaseOrderId,
      deliveryReceiptNo: supplierReceipts.deliveryReceiptNo,
      invoiceNo: supplierReceipts.invoiceNo,
      deliveredByName: supplierReceipts.deliveredByName,
      receivedByName: users.fullName,
      receivedAt: supplierReceipts.receivedAt,
      signedAt: supplierReceipts.signedAt,
    })
    .from(supplierReceipts)
    .innerJoin(users, eq(supplierReceipts.receivedBy, users.userId))
    .where(eq(supplierReceipts.purchaseOrderId, purchaseOrderId))
    .orderBy(desc(supplierReceipts.receivedAt), desc(supplierReceipts.supplierReceiptId));
}

/**
 * One recorded receipt with its supplier, PO status, signer, and inspected
 * lines. The line quantity and value totals are added by the service.
 */
export async function findSupplierReceiptDetail(
  tx: Tx,
  supplierReceiptId: number,
): Promise<Omit<SupplierReceiptDetail, "acceptedTotalCents"> | null> {
  const [header] = await tx
    .select({
      supplierReceiptId: supplierReceipts.supplierReceiptId,
      purchaseOrderId: supplierReceipts.purchaseOrderId,
      purchaseOrderStatus: purchaseOrders.status,
      deliveryReceiptNo: supplierReceipts.deliveryReceiptNo,
      invoiceNo: supplierReceipts.invoiceNo,
      receivedByName: users.fullName,
      receivedAt: supplierReceipts.receivedAt,
      deliveredByName: supplierReceipts.deliveredByName,
      signedByName: signer.fullName,
      signedAt: supplierReceipts.signedAt,
      supplierName: suppliers.supplierName,
      contactPerson: suppliers.contactPerson,
      contactDetails: suppliers.contactDetails,
      address: suppliers.address,
    })
    .from(supplierReceipts)
    .innerJoin(
      purchaseOrders,
      eq(supplierReceipts.purchaseOrderId, purchaseOrders.purchaseOrderId),
    )
    .innerJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.supplierId))
    .innerJoin(users, eq(supplierReceipts.receivedBy, users.userId))
    .leftJoin(signer, eq(supplierReceipts.signedBy, signer.userId))
    .where(eq(supplierReceipts.supplierReceiptId, supplierReceiptId))
    .limit(1);

  if (!header) {
    return null;
  }

  const lines = await tx
    .select({
      supplierReceiptLineId: supplierReceiptLines.supplierReceiptLineId,
      purchaseOrderLineId: supplierReceiptLines.purchaseOrderLineId,
      itemCode: items.itemCode,
      itemName: items.itemName,
      unit: items.unit,
      orderedQty: purchaseOrderLines.orderedQty,
      deliveredQty: supplierReceiptLines.deliveredQty,
      acceptedQty: supplierReceiptLines.acceptedQty,
      rejectedQty: supplierReceiptLines.rejectedQty,
      unitPrice: purchaseOrderLines.unitPrice,
      inspectionNotes: supplierReceiptLines.inspectionNotes,
    })
    .from(supplierReceiptLines)
    .innerJoin(
      purchaseOrderLines,
      eq(supplierReceiptLines.purchaseOrderLineId, purchaseOrderLines.purchaseOrderLineId),
    )
    .innerJoin(
      purchaseRequisitionLines,
      eq(purchaseOrderLines.purchaseRequisitionLineId, purchaseRequisitionLines.purchaseRequisitionLineId),
    )
    .innerJoin(items, eq(purchaseRequisitionLines.itemId, items.itemId))
    .where(eq(supplierReceiptLines.supplierReceiptId, supplierReceiptId))
    .orderBy(asc(supplierReceiptLines.supplierReceiptLineId));

  const { supplierName, contactPerson, contactDetails, address, ...rest } = header;

  return {
    ...rest,
    supplier: { supplierName, contactPerson, contactDetails, address },
    lines,
  };
}

/** Locks one receipt for its sign-off so two clicks cannot both succeed. */
export async function lockSupplierReceipt(
  tx: Tx,
  supplierReceiptId: number,
): Promise<{ supplierReceiptId: number; purchaseOrderId: number; signedAt: Date | null } | null> {
  const [row] = await tx
    .select({
      supplierReceiptId: supplierReceipts.supplierReceiptId,
      purchaseOrderId: supplierReceipts.purchaseOrderId,
      signedAt: supplierReceipts.signedAt,
    })
    .from(supplierReceipts)
    .where(eq(supplierReceipts.supplierReceiptId, supplierReceiptId))
    .for("update");

  return row ?? null;
}

/** Marks one recorded receipt as signed by the given user. */
export async function signSupplierReceipt(
  tx: Tx,
  input: { supplierReceiptId: number; signedBy: number; signedAt: Date },
): Promise<void> {
  await tx
    .update(supplierReceipts)
    .set({ signedBy: input.signedBy, signedAt: input.signedAt })
    .where(eq(supplierReceipts.supplierReceiptId, input.supplierReceiptId));
}
