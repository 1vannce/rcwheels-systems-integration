"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/modules/core";

import { updateSupplierAction } from "../actions/action.update-supplier";
import type { SupplierDto } from "../types/purchasing.dto";
import { SupplierFields } from "./supplier-form";

/**
 * Modal popup for editing an existing supplier's details (BR-PU-04).
 */
export function EditSupplierModal({
  supplier,
  onSaved,
}: {
  supplier: SupplierDto;
  onSaved?: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);

  const [result, formAction] = useActionState(
    async (previous: ActionResult | null, formData: FormData) => {
      const next = await updateSupplierAction(previous, formData);

      if (next.ok) {
        setOpen(false);
        onSaved?.(next.message ?? `Supplier "${supplier.supplierName}" saved.`);
      }

      return next;
    },
    null,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        Edit
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="gap-1 border-b pb-4">
          <DialogTitle className="text-xl font-semibold [font-stretch:85%]">
            Edit {supplier.supplierName}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Update supplier contact details and address. Existing purchase orders keep their stored
            version snapshots.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="supplierId" value={supplier.supplierId} />

          <SupplierFields
            key={`${supplier.supplierId}-${open ? "open" : "closed"}`}
            idPrefix={`edit-${supplier.supplierId}`}
            supplier={supplier}
            gridClassName="grid gap-3 sm:grid-cols-2"
          />

          <FormMessage result={result} />

          <DialogFooter className="border-t pt-4">
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <SubmitButton>Save supplier</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
