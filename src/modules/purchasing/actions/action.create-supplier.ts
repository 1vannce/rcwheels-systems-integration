"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { CreateSupplierDto } from "../schemas/supplier.dto";
import { createSupplierService } from "../services/supplier.service";
import { textField } from "./utils/purchasing-action.form-data.util";

/**
 * Adds a supplier record. Restricted to Purchasing Staff (BR-PU-04).
 */
export async function createSupplierAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let supplierName: string;

  try {
    const user = await requireRole(["purchasing_staff"], "supplier.create");

    const parsed = CreateSupplierDto.safeParse({
      supplierName: textField(formData, "supplierName"),
      contactPerson: textField(formData, "contactPerson"),
      contactDetails: textField(formData, "contactDetails"),
      address: textField(formData, "address"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    await createSupplierService(user, parsed.data);
    supplierName = parsed.data.supplierName;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/purchasing/suppliers");
  revalidatePath("/purchasing/orders");

  return { ok: true, message: `Supplier "${supplierName}" added.` };
}
