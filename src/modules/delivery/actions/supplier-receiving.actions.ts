"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import {
  ReceiveSupplierDeliverySchema,
  SignSupplierReceiptSchema,
} from "../schemas/delivery.schema";
import { receiveSupplierDelivery } from "../services/supplier-receiving.service";
import { signSupplierReceiptService } from "../services/supplier-receipt-document.service";

/** What the receiving form gets back: the new receipt ID lets it open the printed page. */
export type ReceiveSupplierDeliveryActionResult =
  | { ok: true; message?: string; supplierReceiptId?: number }
  | { ok: false; error: string };

function text(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/** The JSON line list a form keeps in a hidden field; malformed input becomes []. */
function lines(formData: FormData): unknown {
  try {
    return JSON.parse(text(formData, "lines") || "[]");
  } catch {
    return [];
  }
}

/**
 * Records and inspects a supplier delivery against a placed PO. Recording
 * accept or reject is the Custodian's inspection, so only the Custodian may
 * call it (BR-SR-03).
 */
export async function receiveSupplierDeliveryAction(
  _previous: ReceiveSupplierDeliveryActionResult | null,
  formData: FormData,
): Promise<ReceiveSupplierDeliveryActionResult> {
  let outcome: "closed" | "accepted" | "nothing-accepted" = "accepted";
  let supplierReceiptId = 0;

  try {
    const user = await requireRole(["inventory_custodian"], "supplier_receipt.receive");
    const parsed = ReceiveSupplierDeliverySchema.safeParse({
      purchaseOrderId: text(formData, "purchaseOrderId"),
      deliveryReceiptNo: text(formData, "deliveryReceiptNo"),
      invoiceNo: text(formData, "invoiceNo"),
      deliveredByName: text(formData, "deliveredByName"),
      lines: lines(formData),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const result = await receiveSupplierDelivery(user, parsed.data);
    supplierReceiptId = result.supplierReceiptId;

    outcome =
      result.movementIds.length === 0
        ? "nothing-accepted"
        : result.purchaseOrderStatus === "closed"
          ? "closed"
          : "accepted";
  } catch (error) {
    const failure = actionFailure(error);

    // A refusal can mean the PO changed since the page loaded, so refresh the
    // outstanding balances the form shows.
    revalidatePath("/delivery", "layout");

    return failure;
  }

  revalidatePath("/delivery", "layout");
  revalidatePath("/purchasing", "layout");

  return {
    ok: true,
    supplierReceiptId,
    message: {
      closed: "Delivery received. The purchase order is fully received and closed.",
      accepted: "Delivery received. Accepted items were added to stock.",
      "nothing-accepted": "Delivery recorded. Nothing was accepted, so no stock was added.",
    }[outcome],
  };
}

/**
 * Signs a recorded supplier receipt once. The sign-off is the Custodian's
 * attestation that the quantities on the receipt were inspected.
 */
export async function signSupplierReceiptAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireRole(["inventory_custodian"], "supplier_receipt.sign");
    const parsed = SignSupplierReceiptSchema.safeParse({
      supplierReceiptId: text(formData, "supplierReceiptId"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    await signSupplierReceiptService(user, parsed.data.supplierReceiptId);
  } catch (error) {
    revalidatePath("/delivery", "layout");

    return actionFailure(error);
  }

  revalidatePath("/delivery", "layout");

  return { ok: true, message: "Supplier receipt signed." };
}
