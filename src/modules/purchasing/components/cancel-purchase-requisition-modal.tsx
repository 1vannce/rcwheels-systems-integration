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
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/modules/core";

import { cancelPurchaseRequisitionAction } from "../actions/action.cancel-purchase-requisition";
import { formatPrNumber } from "../utils/pr-number.util";

/**
 * Purchasing Staff close a PR whose demand no longer needs buying. The copy
 * makes clear that only the PR changes; a draft or active PO must be settled
 * first, and the source requisition is not cancelled.
 */
export function CancelPurchaseRequisitionModal({
  purchaseRequisitionId,
}: {
  purchaseRequisitionId: number;
}) {
  const [open, setOpen] = useState(false);
  const [result, formAction] = useActionState(
    async (previous: ActionResult | null, formData: FormData) => {
      const next = await cancelPurchaseRequisitionAction(previous, formData);

      if (next.ok) {
        setOpen(false);
      }

      return next;
    },
    null,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>
        Cancel PR
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="gap-1 border-b pb-4">
          <DialogTitle className="text-xl font-semibold [font-stretch:85%]">
            Cancel {formatPrNumber(purchaseRequisitionId)}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            This purchase request leaves the purchasing queue. No purchase
            order, requisition, or stock quantity changes. If a draft or active
            PO is linked, discard or settle it first; the server checks again.
            The source request stays in its current status, including Awaiting
            Stock, because requisition cancellation is a separate feature.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="flex flex-col gap-4">
          <input
            type="hidden"
            name="purchaseRequisitionId"
            value={purchaseRequisitionId}
          />

          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={`cancel-pr-reason-${purchaseRequisitionId}`}
              className="text-xs"
            >
              Reason
            </Label>
            <textarea
              id={`cancel-pr-reason-${purchaseRequisitionId}`}
              name="reason"
              required
              minLength={3}
              maxLength={300}
              rows={2}
              className="field-control min-h-16 py-2"
              placeholder="Explain why this demand is no longer needed"
            />
          </div>

          <FormMessage result={result} />

          <DialogFooter className="border-t pt-4">
            <DialogClose render={<Button type="button" variant="outline" />}>
              Keep PR
            </DialogClose>
            <SubmitButton variant="destructive">Cancel PR</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
