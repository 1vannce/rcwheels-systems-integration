"use client";

import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { createSupplierAction } from "../actions/action.create-supplier";
import { updateSupplierAction } from "../actions/action.update-supplier";
import type { SupplierDto } from "../types/purchasing.dto";

/**
 * Create or edit a supplier record (BR-PU-04). When `supplier` is provided,
 * submits an update; otherwise creates a new supplier.
 */
export function SupplierForm({
  supplier,
  onCancel,
}: {
  supplier?: SupplierDto;
  onCancel?: () => void;
}) {
  const isEditing = supplier !== undefined;
  const action = isEditing ? updateSupplierAction : createSupplierAction;
  const [result, formAction] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!isEditing && result?.ok) {
      formRef.current?.reset();
    }
  }, [isEditing, result]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">
            {isEditing ? `Edit supplier: ${supplier.supplierName}` : "Add a supplier"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isEditing
              ? "Update supplier contact details and address. Existing purchase orders keep their stored version snapshots."
              : "Add an outside supplier so Purchasing Staff can select it when preparing purchase orders."}
          </p>
        </div>
        {isEditing && onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>

      {isEditing && (
        <input type="hidden" name="supplierId" value={supplier.supplierId} />
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={isEditing ? "edit-supplierName" : "supplierName"}>
            Supplier name
          </Label>
          <Input
            id={isEditing ? "edit-supplierName" : "supplierName"}
            name="supplierName"
            required
            maxLength={120}
            defaultValue={supplier?.supplierName ?? ""}
            placeholder="e.g. Cebu Brake & Tire Supply"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={isEditing ? "edit-contactPerson" : "contactPerson"}>
            Contact person
          </Label>
          <Input
            id={isEditing ? "edit-contactPerson" : "contactPerson"}
            name="contactPerson"
            maxLength={120}
            defaultValue={supplier?.contactPerson ?? ""}
            placeholder="Optional"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={isEditing ? "edit-contactDetails" : "contactDetails"}>
            Contact details
          </Label>
          <Input
            id={isEditing ? "edit-contactDetails" : "contactDetails"}
            name="contactDetails"
            maxLength={200}
            defaultValue={supplier?.contactDetails ?? ""}
            placeholder="Phone or email"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={isEditing ? "edit-address" : "address"}>Address</Label>
          <Input
            id={isEditing ? "edit-address" : "address"}
            name="address"
            maxLength={300}
            defaultValue={supplier?.address ?? ""}
            placeholder="City or street address"
          />
        </div>
      </div>

      <FormMessage result={result} />

      <div className="flex items-center gap-2">
        <SubmitButton>{isEditing ? "Save supplier" : "Add supplier"}</SubmitButton>
      </div>
    </form>
  );
}
