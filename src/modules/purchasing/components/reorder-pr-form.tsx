"use client";

import { useActionState, useState } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { createReorderPurchaseRequisitionAction } from "../actions/action.create-reorder-requisition";
import { formatPrNumber } from "../utils/pr-number.util";

const selectClass = "field-control h-8";

export type ReorderPrFormItem = {
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  available: string;
  reorderPoint: string;
  /** Open PO quantity still on its way plus open PR quantity not yet ordered. */
  coverageQty: string;
  /** The open reorder PR for this item, if one exists. */
  openReorderPurchaseRequisitionId: number | null;
};

/** Drops trailing zeros for display without pulling server-only code into the bundle. */
function formatQuantity(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

/**
 * Raises a reorder purchase requisition for one low-stock item. The quantity
 * starts empty: the reorder point triggers the review and is not an order
 * quantity. Items that already have an open reorder PR are not offered.
 */
export function ReorderPrForm({ items }: { items: ReorderPrFormItem[] }) {
  const [result, formAction] = useActionState(createReorderPurchaseRequisitionAction, null);
  const eligible = items.filter((item) => item.openReorderPurchaseRequisitionId === null);
  const alreadyRaised = items.flatMap((item) =>
    item.openReorderPurchaseRequisitionId === null
      ? []
      : [`${item.itemCode} (${formatPrNumber(item.openReorderPurchaseRequisitionId)})`],
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = eligible.find((item) => item.itemId === selectedId) ?? eligible[0];

  if (items.length === 0) {
    return null;
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Raise a reorder purchase requisition</h2>
        <p className="text-sm text-muted-foreground">
          This raises a purchase requisition for review. It does not approve spending. Check the
          open coverage above before entering a quantity.
        </p>
      </div>

      {selected ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <Label htmlFor="itemId">Item</Label>
            <select
              id="itemId"
              name="itemId"
              required
              className={selectClass}
              value={selected.itemId}
              onChange={(event) => setSelectedId(Number(event.target.value))}
            >
              {eligible.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.itemName} ({item.itemCode})
                </option>
              ))}
            </select>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Available {formatQuantity(selected.available)} {selected.unit} / point{" "}
              {formatQuantity(selected.reorderPoint)}; open coverage{" "}
              {formatQuantity(selected.coverageQty)} {selected.unit}.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="requestedQty">Quantity to request ({selected.unit})</Label>
            {/* Keyed by item so a quantity checked for one item never carries to another. */}
            <Input
              key={selected.itemId}
              id="requestedQty"
              name="requestedQty"
              required
              inputMode="decimal"
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Every item on this list already has an open reorder purchase requisition.
        </p>
      )}

      {alreadyRaised.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Already raised: {alreadyRaised.join(", ")}. Follow up with Purchasing on those.
        </p>
      )}

      <FormMessage result={result} />
      {selected && (
        <div>
          <SubmitButton>Create reorder purchase requisition</SubmitButton>
        </div>
      )}
    </form>
  );
}
