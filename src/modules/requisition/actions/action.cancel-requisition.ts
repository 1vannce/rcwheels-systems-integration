"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CancelRequisitionDto } from "../schemas/requisition.dto";
import { cancelRequisitionService } from "../services/requisition.cancel.service";
import { textField } from "./utils/requisition-action.form-data.util";

/**
 * Cancels a requisition or its remaining unissued balance with a required
 * reason (BR-RQ-13).
 */
export async function cancelRequisitionAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const requisitionId = textField(formData, "requisitionId");
  let nextStatus: string;

  try {
    const user = await requireRole(["requisition_approver", "requester"], "requisition.cancel");

    const parsed = CancelRequisitionDto.safeParse({
      requisitionId,
      reason: textField(formData, "reason"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const result = await cancelRequisitionService(user, parsed.data);
    nextStatus = result.status;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/requisitions/approvals");
  revalidatePath("/requisitions/my-requests");
  revalidatePath("/requisitions");
  revalidatePath("/inventory/issue-queue");
  revalidatePath("/inventory/ar-preparation");
  revalidatePath(`/requisitions/${requisitionId}`);

  return {
    ok: true,
    message:
      nextStatus === "delivered"
        ? "Remaining balance cancelled. The request is now Delivered and ready to mark Fulfilled."
        : "Request cancelled.",
  };
}
