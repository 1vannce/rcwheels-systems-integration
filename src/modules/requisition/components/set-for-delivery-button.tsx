"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

import { setForDeliveryAction } from "../actions/action.set-for-delivery";
import type { PendingDeliveryGateDto } from "../types/requisition.dto";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

/**
 * Inventory Control Manager gate card. Appears on a requisition with a
 * prepared AR waiting to be released to For Delivery (BR-RQ-10).
 */
export function SetForDeliveryButton({
  requisitionId,
  gate,
}: {
  requisitionId: number;
  gate: PendingDeliveryGateDto;
}) {
  const [result, formAction] = useActionState(setForDeliveryAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Set For Delivery</h2>
        <p className="text-sm text-muted-foreground">
          Acknowledgement receipt prepared by{" "}
          <span className="font-medium text-foreground">{gate.preparedByName}</span> on{" "}
          {dateFormat.format(new Date(gate.preparedAt))} for delivery personnel{" "}
          <span className="font-medium text-foreground">{gate.deliveryPersonnel}</span>. Approve it
          to move the request For Delivery so the Custodian can dispatch the items.
        </p>
      </div>
      <input type="hidden" name="requisitionId" value={requisitionId} />
      <FormMessage result={result} />
      <div>
        <SubmitButton>Set For Delivery</SubmitButton>
      </div>
    </form>
  );
}
