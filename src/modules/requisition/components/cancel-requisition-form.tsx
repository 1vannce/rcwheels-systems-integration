"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { cancelRequisitionAction } from "../actions/action.cancel-requisition";

/**
 * Allows the assigned Requisition Approver to cancel a request or its remaining
 * unissued balance (BR-RQ-13). Cancelling a requisition never cancels a PO.
 */
export function CancelRequisitionForm({
  requisitionId,
  hasAcceptedItems,
}: {
  requisitionId: number;
  hasAcceptedItems: boolean;
}) {
  const [result, formAction] = useActionState(cancelRequisitionAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">
          {hasAcceptedItems ? "Cancel remaining balance" : "Cancel request"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {hasAcceptedItems
            ? "Cancels all unissued quantities and moves the request to Delivered so it can be marked Fulfilled. Active reservations will be released."
            : "Cancels this request and releases any active stock reservations. Cancelling a request does not cancel any purchase order."}
        </p>
      </div>

      <input type="hidden" name="requisitionId" value={requisitionId} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`cancel-reason-${requisitionId}`}>Reason for cancellation</Label>
        <Input
          id={`cancel-reason-${requisitionId}`}
          name="reason"
          required
          maxLength={300}
          placeholder="Explain why this request or balance is being cancelled"
        />
      </div>

      <FormMessage result={result} />

      <div>
        <SubmitButton variant="destructive">
          {hasAcceptedItems ? "Cancel remaining balance" : "Cancel request"}
        </SubmitButton>
      </div>
    </form>
  );
}
