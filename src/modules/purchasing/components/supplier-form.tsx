"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { createSupplierAction } from "../actions/action.create-supplier";
import type { SupplierDto } from "../types/purchasing.dto";

/** Shared supplier form inputs used by both the create card and the edit modal. */
export function SupplierFields({
  idPrefix,
  supplier,
  gridClassName = "grid gap-3 sm:grid-cols-2 lg:grid-cols-4",
}: {
  idPrefix: string;
  supplier?: Pick<
    SupplierDto,
    "supplierName" | "contactPerson" | "contactDetails" | "address"
  >;
  gridClassName?: string;
}) {
  return (
    <div className={gridClassName}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-supplierName`}>Supplier name</Label>
        <Input
          id={`${idPrefix}-supplierName`}
          name="supplierName"
          required
          maxLength={120}
          defaultValue={supplier?.supplierName ?? ""}
          placeholder="e.g. Cebu Brake & Tire Supply"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-contactPerson`}>Contact person</Label>
        <Input
          id={`${idPrefix}-contactPerson`}
          name="contactPerson"
          maxLength={120}
          defaultValue={supplier?.contactPerson ?? ""}
          placeholder="Optional"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-contactDetails`}>Contact details</Label>
        <Input
          id={`${idPrefix}-contactDetails`}
          name="contactDetails"
          maxLength={200}
          defaultValue={supplier?.contactDetails ?? ""}
          placeholder="Phone or email"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-address`}>Address</Label>
        <Input
          id={`${idPrefix}-address`}
          name="address"
          maxLength={300}
          defaultValue={supplier?.address ?? ""}
          placeholder="City or street address"
        />
      </div>
    </div>
  );
}

/** Add-supplier card rendered below the directory for Purchasing Staff (BR-PU-04). */
export function SupplierForm() {
  const [result, formAction] = useActionState(createSupplierAction, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result?.ok) {
      formRef.current?.reset();
    }
  }, [result]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Add a supplier</h2>
        <p className="text-sm text-muted-foreground">
          Add an outside supplier so Purchasing Staff can select it when preparing purchase orders.
        </p>
      </div>

      <SupplierFields idPrefix="create" />

      <FormMessage result={result} />

      <div>
        <SubmitButton>Add supplier</SubmitButton>
      </div>
    </form>
  );
}
