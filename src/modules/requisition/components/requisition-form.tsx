"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { resubmitRequisitionAction } from "../actions/action.resubmit-requisition";
import { submitRequisitionAction } from "../actions/action.submit-requisition";
import { formatRfNumber } from "../utils/rf-number.util";

const selectClass = "field-control h-8";

const textareaClass = "field-control min-h-20 py-2";

const readonlyInputClass = "field-control h-8";

const defaultDeliveryLocation = "Main Workshop";

/** One item the requester may choose, with the quantity still available. */
export type RequisitionFormItem = {
  itemId: number;
  itemCode: string;
  itemName: string;
  category: string;
  specification: string;
  unit: string;
  available: string;
};

export type RequisitionFormMechanic = {
  userId: number;
  fullName: string;
};

/** Values a resubmit pre-fills from the rejected request. */
export type RequisitionFormInitial = {
  requestedForUserId?: number | null;
  purpose?: string;
  deliveryDate?: string;
  deliveryLocation?: string;
  isUrgent?: boolean;
  lines?: { itemId: number; requestedQty: string }[];
};

/** One editable line. `key` is stable so React keeps each row's inputs. */
type LineRow = {
  key: number;
  itemId: string;
  requestedQty: string;
};

const firstLine = (itemId: string): LineRow => ({ key: 0, itemId, requestedQty: "1" });

/** Formats numbers cleanly without trailing zeros. */
function fmt(value: string | undefined): string {
  if (!value) return "0";
  const n = Number(value);
  return Number.isNaN(n) ? value : n.toLocaleString("en-PH", { maximumFractionDigits: 3 });
}

export function RequisitionForm({
  items,
  mechanics,
  minimumDeliveryDate,
  currentUser,
  autoRfNumber,
  mode = "submit",
  initial,
  requisitionId,
  submitLabel = "Submit RF",
}: {
  items: RequisitionFormItem[];
  mechanics: RequisitionFormMechanic[];
  minimumDeliveryDate: string;
  currentUser?: { userId?: number; fullName: string; role: string };
  /** The automated next RF number predicted by the server, e.g. RF-202611-008. */
  autoRfNumber?: string;
  /** "submit" posts a new request; "resubmit" corrects a rejected one. */
  mode?: "submit" | "resubmit";
  /** Pre-filled values for a resubmit. */
  initial?: RequisitionFormInitial;
  /** The request being corrected, when `mode` is "resubmit". */
  requisitionId?: number;
  submitLabel?: string;
}) {
  const action = mode === "resubmit" ? resubmitRequisitionAction : submitRequisitionAction;
  const [result, formAction] = useActionState(action, null);

  const [lines, setLines] = useState<LineRow[]>(() => {
    if (initial?.lines?.length) {
      return initial.lines.map((line, index) => ({
        key: index,
        itemId: String(line.itemId),
        requestedQty: line.requestedQty,
      }));
    }
    return [firstLine(String(items[0]?.itemId ?? ""))];
  });
  const [nextKey, setNextKey] = useState(initial?.lines?.length ?? 1);

  const itemMap = useMemo(
    () => new Map(items.map((item) => [String(item.itemId), item])),
    [items],
  );

  const itemGroups = useMemo(() => {
    const groups = new Map<string, RequisitionFormItem[]>();

    for (const item of items) {
      const group = groups.get(item.category) ?? [];
      group.push(item);
      groups.set(item.category, group);
    }

    return Array.from(groups.entries());
  }, [items]);

  const payload = lines
    .filter((line) => line.itemId !== "")
    .map((line) => ({ itemId: Number(line.itemId), requestedQty: line.requestedQty }));

  function updateLine(key: number, changes: Partial<Omit<LineRow, "key">>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...changes } : line)),
    );
  }

  function addLine() {
    setLines((current) => [
      ...current,
      { ...firstLine(String(items[0]?.itemId ?? "")), key: nextKey },
    ]);
    setNextKey((key) => key + 1);
  }

  function removeLine(key: number) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="There are no items to request yet"
        description="Ask the Inventory Custodian to add items, then come back to file your request."
      />
    );
  }

  const displayRfNumber =
    mode === "resubmit" && requisitionId
      ? (autoRfNumber ?? formatRfNumber(requisitionId, new Date()))
      : (autoRfNumber ?? "auto");

  const employeeId = currentUser?.userId
    ? `EMP-${String(currentUser.userId).padStart(4, "0")}`
    : "EMP-0003";

  return (
    <form action={formAction} className="flex flex-col gap-6 rounded-lg border bg-card p-4 sm:p-6">
      {mode === "resubmit" && <input type="hidden" name="requisitionId" value={requisitionId} />}
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />

      {/* ── Top Metadata Section ── */}
      <div className="grid gap-4 sm:grid-cols-2">
        {/* RF no. */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rf-no" className="text-xs font-medium text-muted-foreground">
            RF no.
          </Label>
          <input
            id="rf-no"
            readOnly
            value={displayRfNumber}
            className={`${readonlyInputClass} text-base font-bold tabular-nums text-foreground [font-stretch:75%]`}
          />
        </div>

        {/* Requisition date */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requisition-date" className="text-xs font-medium text-muted-foreground">
            Requisition date
          </Label>
          <input
            id="requisition-date"
            readOnly
            value={minimumDeliveryDate}
            className={readonlyInputClass}
          />
        </div>

        {/* Requester name */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requester-name" className="text-xs font-medium text-muted-foreground">
            Requester name
          </Label>
          <input
            id="requester-name"
            readOnly
            value={currentUser?.fullName ?? "Rosa Villareal"}
            className={readonlyInputClass}
          />
        </div>

        {/* Employee ID */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-id" className="text-xs font-medium text-muted-foreground">
            Employee ID
          </Label>
          <input
            id="employee-id"
            readOnly
            value={employeeId}
            className={`${readonlyInputClass} tabular-nums`}
          />
        </div>

        {/* For mechanic (optional) */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="requestedForUserId" className="text-xs font-medium text-muted-foreground">
            For mechanic (optional)
          </Label>
          <select
            id="requestedForUserId"
            name="requestedForUserId"
            defaultValue={String(initial?.requestedForUserId ?? "")}
            className={selectClass}
          >
            <option value="">This request is for me</option>
            {mechanics.map((mechanic) => (
              <option key={mechanic.userId} value={mechanic.userId}>
                {mechanic.fullName}
              </option>
            ))}
          </select>
        </div>

        {/* Mark as urgent */}
        <div className="flex items-center gap-2 pt-6">
          <input
            id="isUrgent"
            name="isUrgent"
            type="checkbox"
            defaultChecked={initial?.isUrgent ?? false}
            className="size-4 accent-primary"
          />
          <Label htmlFor="isUrgent" className="cursor-pointer text-sm font-normal">
            Mark as urgent (goes to the top of the approver&apos;s queue)
          </Label>
        </div>

        {/* Delivery date */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="deliveryDate" className="text-xs font-medium text-muted-foreground">
            Delivery date <span className="text-destructive">*</span>
          </Label>
          <Input
            id="deliveryDate"
            name="deliveryDate"
            type="date"
            min={minimumDeliveryDate}
            required
            defaultValue={initial?.deliveryDate ?? minimumDeliveryDate}
          />
        </div>

        {/* Delivery location */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="deliveryLocation" className="text-xs font-medium text-muted-foreground">
            Delivery location
          </Label>
          <Input
            id="deliveryLocation"
            name="deliveryLocation"
            readOnly
            maxLength={200}
            defaultValue={initial?.deliveryLocation ?? defaultDeliveryLocation}
            className="cursor-not-allowed bg-muted text-muted-foreground"
          />
        </div>
      </div>

      {/* Remarks / Purpose */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="purpose" className="text-xs font-medium text-muted-foreground">
          Purpose <span className="text-destructive">*</span>
        </Label>
        <textarea
          id="purpose"
          name="purpose"
          required
          rows={2}
          maxLength={300}
          defaultValue={initial?.purpose ?? ""}
          className={textareaClass}
          placeholder="What the items are for (e.g. Brake replacement batch for Bay 2)"
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Items</h2>
          <Button type="button" variant="outline" size="sm" onClick={addLine}>
            <PlusIcon aria-hidden="true" />
            Add item
          </Button>
        </div>

        {lines.length === 0 ? (
          <div
            role="status"
            className="rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center"
          >
            <p className="text-sm font-medium">No items added yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Select Add item to add an item before submitting.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {lines.map((line, index) => {
              const item = itemMap.get(line.itemId);
              const itemFieldId = `line-item-${line.key}`;
              const qtyFieldId = `line-qty-${line.key}`;

              return (
                <li key={line.key} className="rounded-lg border bg-card p-3 sm:p-4">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Label
                        htmlFor={itemFieldId}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Item {index + 1} <span className="text-destructive">*</span>
                      </Label>
                      <select
                        id={itemFieldId}
                        value={line.itemId}
                        onChange={(event) => updateLine(line.key, { itemId: event.target.value })}
                        required
                        className={selectClass}
                      >
                        {itemGroups.map(([category, categoryItems]) => (
                          <optgroup key={category} label={category}>
                            {categoryItems.map((choice) => (
                              <option key={choice.itemId} value={choice.itemId}>
                                {choice.itemCode} — {choice.itemName}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      {item && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full border bg-muted px-2 py-0.5 text-muted-foreground">
                            Available: {fmt(item.available)} {item.unit}
                          </span>
                          <span className="text-muted-foreground">{item.specification}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex w-full flex-col gap-1.5 sm:w-32">
                        <Label
                          htmlFor={qtyFieldId}
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Quantity <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id={qtyFieldId}
                          value={line.requestedQty}
                          onChange={(event) =>
                            updateLine(line.key, { requestedQty: event.target.value })
                          }
                          inputMode="decimal"
                          required
                          className="text-right font-medium tabular-nums"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeLine(line.key)}
                        aria-label={`Remove item ${index + 1}`}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <FormMessage result={result} />

      {/* ── Form Actions ── */}
      {result?.ok ? (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button nativeButton={false} render={<Link href="/requisitions/my-requests" />}>
            View my requests
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Start another request
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-3 pt-2">
          <SubmitButton>{submitLabel}</SubmitButton>
          <Button
            nativeButton={false}
            type="button"
            variant="outline"
            render={<Link href="/requisitions/my-requests" />}
          >
            Cancel
          </Button>
        </div>
      )}
    </form>
  );
}
