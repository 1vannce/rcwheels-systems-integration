"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

import { signSupplierReceiptAction } from "../actions/supplier-receiving.actions";

/**
 * The Custodian signs a recorded supplier receipt once. Signing records the
 * attestation and timestamp; it changes no stock and no PO figure.
 */
export function SignSupplierReceiptButton({
  supplierReceiptId,
}: {
  supplierReceiptId: number;
}) {
  const router = useRouter();
  const [result, formAction] = useActionState(signSupplierReceiptAction, null);

  useEffect(() => {
    if (result?.ok) {
      router.refresh();
    }
  }, [result, router]);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3 rounded-lg border bg-card p-4 print:hidden sm:p-5"
    >
      <input type="hidden" name="supplierReceiptId" value={supplierReceiptId} />
      <div>
        <h2 className="text-sm font-semibold">Sign this supplier receipt</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Signing records that the Custodian inspected this delivery. It changes no stock
          and no purchase order figure.
        </p>
      </div>
      <FormMessage result={result} />
      <div>
        <SubmitButton>Sign receipt</SubmitButton>
      </div>
    </form>
  );
}
