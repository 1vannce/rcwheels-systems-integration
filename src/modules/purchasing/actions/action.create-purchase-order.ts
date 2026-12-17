"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CreatePurchaseOrderDto } from "../schemas/purchase-order.dto";
import { createPurchaseOrderService } from "../services/purchase-order.create.service";
import { readLines, textField } from "./utils/purchasing-action.form-data.util";

/**
 * Creates a pending PO draft from an open purchase request. The action
 * authenticates the Purchasing Staff, parses the whole form with the DTO, calls
 * exactly one service, then opens the new PO. Staying on the form would show
 * "This purchase request cannot be ordered" once the PR is fully covered,
 * which reads like a failure.
 */
export async function createPurchaseOrderAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const purchaseRequisitionId = textField(formData, "purchaseRequisitionId");
  const deliveryTerms = textField(formData, "deliveryTerms");
  let purchaseOrderId: number;

  try {
    const user = await requireRole(
      ["purchasing_staff"],
      "purchase_order.create",
    );

    const parsed = CreatePurchaseOrderDto.safeParse({
      purchaseRequisitionId,
      supplierId: textField(formData, "supplierId"),
      sourceQuoteId: textField(formData, "sourceQuoteId") || undefined,
      deliveryTerms: deliveryTerms || undefined,
      deliveryFee: textField(formData, "deliveryFee"),
      discount: textField(formData, "discount"),
      lines: readLines(formData),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const created = await createPurchaseOrderService(user, parsed.data);
    purchaseOrderId = created.purchaseOrderId;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/purchasing/orders");
  revalidatePath("/purchasing/requisitions");
  redirect(`/purchasing/orders/${purchaseOrderId}`);
}
