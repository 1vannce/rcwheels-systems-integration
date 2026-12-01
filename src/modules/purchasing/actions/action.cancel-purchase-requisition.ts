"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CancelPurchaseRequisitionDto } from "../schemas/purchase-requisition.dto";
import { cancelPurchaseRequisitionService } from "../services/purchase-requisition.cancel.service";
import { formatPrNumber } from "../utils/pr-number.util";
import { textField } from "./utils/purchasing-action.form-data.util";

/**
 * Purchasing Staff cancel an open purchase request whose demand has died.
 * The service refuses while a draft or active PO still needs a decision.
 */
export async function cancelPurchaseRequisitionAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireRole(
      ["purchasing_staff"],
      "purchase_requisition.cancel",
    );
    const parsed = CancelPurchaseRequisitionDto.safeParse({
      purchaseRequisitionId: textField(formData, "purchaseRequisitionId"),
      reason: textField(formData, "reason"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const { requisitionId } = await cancelPurchaseRequisitionService(
      user,
      parsed.data,
    );

    revalidatePath("/purchasing/requisitions");
    if (requisitionId !== null) {
      revalidatePath(`/requisitions/${requisitionId}`);
    }

    return {
      ok: true,
      message: `${formatPrNumber(parsed.data.purchaseRequisitionId)} cancelled.`,
    };
  } catch (error) {
    return actionFailure(error);
  }
}
