"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { ReviseSupplierQuoteDto } from "../schemas/supplier-quote.dto";
import { reviseSupplierQuoteService } from "../services/supplier-quote.service";
import {
  readQuoteFields,
  textField,
} from "./utils/purchasing-action.form-data.util";

/**
 * Appends a revised supplier offer. The service resolves the PR and supplier
 * from the stored quote, so the browser cannot move it.
 */
export async function reviseSupplierQuoteAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let message: string;
  let purchaseRequisitionId: number | null = null;

  try {
    const user = await requireRole(
      ["purchasing_staff"],
      "supplier_quote.revise",
    );
    const parsed = ReviseSupplierQuoteDto.safeParse({
      quoteId: textField(formData, "quoteId"),
      ...readQuoteFields(formData),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    const result = await reviseSupplierQuoteService(user, parsed.data);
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
