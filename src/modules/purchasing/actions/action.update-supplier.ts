"use server";

import { revalidatePath } from "next/cache";

import { actionFailure, requireRole, type ActionResult } from "@/modules/core";

import { UpdateSupplierDto } from "../schemas/supplier.dto";
import { updateSupplierService } from "../services/supplier.service";
import { textField } from "./utils/purchasing-action.form-data.util";

/**
 * Updates an existing supplier's details. Restricted to Purchasing Staff (BR-PU-04).
 */
export async function updateSupplierAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  let supplierName: string;

  try {
    const user = await requireRole(["purchasing_staff"], "supplier.update");

    const parsed = UpdateSupplierDto.safeParse({
      supplierId: textField(formData, "supplierId"),
      supplierName: textField(formData, "supplierName"),
      contactPerson: textField(formData, "contactPerson"),
      contactDetails: textField(formData, "contactDetails"),
      address: textField(formData, "address"),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    await updateSupplierService(user, parsed.data);
    supplierName = parsed.data.supplierName;
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/purchasing/suppliers");
  revalidatePath("/purchasing/orders");

  return { ok: true, message: `Supplier "${supplierName}" saved.` };
}
