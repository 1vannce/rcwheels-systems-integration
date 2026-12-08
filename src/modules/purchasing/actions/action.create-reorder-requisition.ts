"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CreateReorderPurchaseRequisitionDto } from "../schemas/purchase-requisition.dto";
import { createReorderPurchaseRequisitionService } from "../services/purchase-requisition.create-reorder.service";
import { formatPrNumber } from "../utils/pr-number.util";
import { textField } from "./utils/purchasing-action.form-data.util";

/**
 * Raises a reorder purchase requisition from the low-stock review. The action
 * authenticates the Custodian, parses the form with the DTO, and calls exactly
 * one service.
 */
export async function createReorderPurchaseRequisitionAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let message: string;

  try {
    const user = await requireRole(["inventory_custodian"], "purchase_requisition.create");

    const parsed = CreateReorderPurchaseRequisitionDto.safeParse({
      itemId: textField(formData, "itemId"),
      requestedQty: textField(formData, "requestedQty"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const { purchaseRequisitionId } = await createReorderPurchaseRequisitionService(
      user,
      parsed.data,
    );

    message = `Reorder purchase requisition ${formatPrNumber(purchaseRequisitionId)} created.`;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/inventory/low-stock");
  revalidatePath("/inventory/items");
  revalidatePath("/purchasing/requisitions");

  return { ok: true, message };
}
