"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CreateSupplierQuoteDto } from "../schemas/supplier-quote.dto";
import { createSupplierQuoteService } from "../services/supplier-quote.service";
import {
  readQuoteFields,
  textField,
} from "./utils/purchasing-action.form-data.util";

/**
 * Records a supplier quote on an open purchase request. The action
 * authenticates the Purchasing Staff, parses the form with the DTO, and calls
 * exactly one service.
 */
export async function createSupplierQuoteAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let message: string;
  let purchaseRequisitionId: number | null = null;

  try {
    const user = await requireRole(
      ["purchasing_staff"],
      "supplier_quote.create",
    );
    const parsed = CreateSupplierQuoteDto.safeParse({
      purchaseRequisitionId: textField(formData, "purchaseRequisitionId"),
      supplierId: textField(formData, "supplierId"),
      ...readQuoteFields(formData),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const result = await createSupplierQuoteService(user, parsed.data);
    purchaseRequisitionId = result.purchaseRequisitionId;
    message = `Supplier quote version ${result.versionNo} recorded for PR #${result.purchaseRequisitionId}.`;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/purchasing/requisitions");

  if (purchaseRequisitionId !== null) {
    revalidatePath(`/purchasing/requisitions/${purchaseRequisitionId}`);
  }

  return { ok: true, message };
}
