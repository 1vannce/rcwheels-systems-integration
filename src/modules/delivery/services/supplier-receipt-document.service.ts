import "server-only";

import { db } from "@/db";
import {
  BlockedActionError,
  recordAudit,
  runBusinessEvent,
  type AppRole,
  type AppUser,
} from "@/modules/core";
import { lineTotalCents, sumCents } from "@/modules/purchasing";

import {
  findSupplierReceiptDetail,
  lockSupplierReceipt,
  signSupplierReceipt,
} from "../repositories/supplier-receipt.repository";
import type { SupplierReceiptDetail } from "../types/delivery.type";

const VIEW_ACTION = "supplier_receipt.view";
const SIGN_ACTION = "supplier_receipt.sign";

/**
 * Who may open and print a recorded supplier receipt. The receiving queue's
 * roles can print it, and Purchasing and Accounting can open it for the
 * delivery and invoice records they work with.
 */
export const supplierReceiptViewRoles: readonly AppRole[] = [
  "inventory_custodian",
  "delivery_operations",
  "purchasing_staff",
  "accounting_associate",
  "system_administrator",
];

function blocked(
  action: string,
  supplierReceiptId: number,
  message: string,
  details: Record<string, unknown>,
): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "supplier_receipts",
    entityId: supplierReceiptId,
    action,
    details,
  });
}

/**
 * One recorded supplier receipt as its printable document shows it. The
 * accepted value is derived from accepted quantity × PO line price, the same
 * figures the stock posting used.
 */
export async function getSupplierReceiptDetailService(
  actor: AppUser,
  supplierReceiptId: number,
): Promise<SupplierReceiptDetail | null> {
  if (!supplierReceiptViewRoles.includes(actor.role)) {
    throw blocked(VIEW_ACTION, supplierReceiptId, "Your role cannot open supplier receipts.", {
      role: actor.role,
    });
  }

  const detail = await db.transaction((tx) =>
    findSupplierReceiptDetail(tx, supplierReceiptId),
  );

  if (!detail) {
    return null;
  }

  return {
    ...detail,
    acceptedTotalCents: sumCents(
      detail.lines.map((line) => lineTotalCents(line.acceptedQty, line.unitPrice)),
    ),
  };
}

/**
 * The Custodian signs a recorded supplier receipt once. The sign-off records
 * who attested to the receipt and when; it changes no stock and no PO figure,
 * and a second signature is refused. The audit entry commits with the
 * signature or not at all.
 */
export async function signSupplierReceiptService(
  actor: AppUser,
  supplierReceiptId: number,
): Promise<{ supplierReceiptId: number; signedAt: Date }> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "inventory_custodian") {
      throw blocked(
        SIGN_ACTION,
        supplierReceiptId,
        "Only the Inventory Custodian can sign a supplier receipt.",
        { supplierReceiptId, role: actor.role },
      );
    }

    const receipt = await lockSupplierReceipt(tx, supplierReceiptId);

    if (!receipt) {
      throw blocked(
        SIGN_ACTION,
        supplierReceiptId,
        "The supplier receipt no longer exists.",
        { supplierReceiptId },
      );
    }

    if (receipt.signedAt) {
      throw blocked(
        SIGN_ACTION,
        supplierReceiptId,
        "This supplier receipt is already signed.",
        { supplierReceiptId },
      );
    }

    const signedAt = new Date();

    await signSupplierReceipt(tx, {
      supplierReceiptId,
      signedBy: actor.userId,
      signedAt,
    });

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "supplier_receipts",
      entityId: supplierReceiptId,
      action: SIGN_ACTION,
      details: {
        purchaseOrderId: receipt.purchaseOrderId,
        signedAt: signedAt.toISOString(),
      },
    });

    return { supplierReceiptId, signedAt };
  });
}
