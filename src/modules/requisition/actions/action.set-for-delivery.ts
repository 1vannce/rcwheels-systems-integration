"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { SetForDeliveryDto } from "../schemas/requisition.dto";
import { setForDeliveryService } from "../services/requisition.for-delivery.service";
import { textField } from "./utils/requisition-action.form-data.util";

/**
 * Inventory Control Manager gate that approves a prepared AR and moves the
 * request to For Delivery (BR-RQ-10, PLAN decision 5).
 */
export async function setForDeliveryAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const requisitionId = textField(formData, "requisitionId");

  try {
    const user = await requireRole(["inventory_manager"], "requisition.set-for-delivery");
    const parsed = SetForDeliveryDto.safeParse({ requisitionId });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    await setForDeliveryService(user, parsed.data);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/inventory/delivery-gate");
  revalidatePath("/inventory/dispatch");
  revalidatePath("/inventory/ar-preparation");
  revalidatePath("/requisitions");
  revalidatePath("/requisitions/my-requests");
  revalidatePath("/notifications");
  revalidatePath(`/requisitions/${requisitionId}`);

  return {
    ok: true,
    message: "Request set For Delivery; the Custodian can now dispatch the items.",
  };
}
