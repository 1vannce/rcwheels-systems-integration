"use client";

import { useActionState, useState } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/modules/core";

import {
  agreeSupplierDiscrepancyAction,
  createSupplierDiscrepancyAction,
  resolveSupplierDiscrepancyAction,
  updateSupplierDiscrepancyAction,
} from "../actions/supplier-discrepancy.actions";
import type {
  SupplierCommitmentAction,
  SupplierDiscrepancy,
} from "../types/supplier-discrepancy.type";
import { formatQuantity } from "../utils/quantity.util";

const selectClass = "field-control h-8";

/** A purchase order the Custodian may report against, with its lines. */
export type DiscrepancyOrderOption = {
  purchaseOrderId: number;
  label: string;
  supplierName: string;
  lines: {
    purchaseOrderLineId: number;
    itemCode: string;
    itemName: string;
    unit: string;
    outstandingQty: string;
  }[];
};

/** Today in Manila, for the date input's default. */
function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

/**
 * The Custodian records a problem the receipt did not raise by itself: a wrong
 * item, an excess, or damage found after delivery (BR-SR-07). It posts no stock.
 */
export function CreateSupplierDiscrepancyForm({
  orders,
}: {
  orders: DiscrepancyOrderOption[];
}) {
  const [purchaseOrderId, setPurchaseOrderId] = useState(orders[0]?.purchaseOrderId ?? 0);
  const [purchaseOrderLineId, setPurchaseOrderLineId] = useState(
    orders[0]?.lines[0]?.purchaseOrderLineId ?? 0,
  );
  const [affectedQty, setAffectedQty] = useState("");
  const [problem, setProblem] = useState("");
  const [result, formAction] = useActionState(
    async (previous: ActionResult | null, formData: FormData) => {
      const next = await createSupplierDiscrepancyAction(previous, formData);

      if (next.ok) {
        setAffectedQty("");
        setProblem("");
      }

      return next;
    },
    null,
  );

  const order = orders.find((candidate) => candidate.purchaseOrderId === purchaseOrderId);
  const lines = order?.lines ?? [];

  function chooseOrder(id: number) {
    const next = orders.find((candidate) => candidate.purchaseOrderId === id);

    setPurchaseOrderId(id);
    setPurchaseOrderLineId(next?.lines[0]?.purchaseOrderLineId ?? 0);
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Record a report by hand</h2>
        <p className="text-sm text-muted-foreground">
          Use this for a problem the receipt does not raise on its own: a wrong item, an excess,
          or damage found after delivery. It posts no stock.
        </p>
      </div>

      {orders.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No placed purchase order is available to report against.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sdr-purchase-order">Purchase order</Label>
              <select
                id="sdr-purchase-order"
                required
                className={selectClass}
                value={purchaseOrderId}
                onChange={(event) => chooseOrder(Number(event.target.value))}
              >
                {orders.map((order) => (
                  <option key={order.purchaseOrderId} value={order.purchaseOrderId}>
                    {order.label} · {order.supplierName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sdr-purchase-order-line">Item</Label>
              <select
                id="sdr-purchase-order-line"
                required
                className={selectClass}
                value={purchaseOrderLineId}
                onChange={(event) => setPurchaseOrderLineId(Number(event.target.value))}
              >
                {lines.map((line) => (
                  <option key={line.purchaseOrderLineId} value={line.purchaseOrderLineId}>
                    {line.itemCode} {line.itemName} ·{" "}
                    {formatQuantity(line.outstandingQty)} {line.unit} outstanding
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sdr-affected-qty">Affected quantity</Label>
              <Input
                id="sdr-affected-qty"
                name="affectedQty"
                required
                inputMode="decimal"
                value={affectedQty}
                onChange={(event) => setAffectedQty(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="sdr-problem">What is wrong</Label>
              <Input
                id="sdr-problem"
                name="problem"
                required
                minLength={3}
                maxLength={300}
                value={problem}
                onChange={(event) => setProblem(event.target.value)}
              />
            </div>
          </div>

          <input type="hidden" name="purchaseOrderId" value={purchaseOrderId} />
          <input type="hidden" name="purchaseOrderLineId" value={purchaseOrderLineId} />
          <FormMessage result={result} />
          <div>
            <SubmitButton>Record report</SubmitButton>
          </div>
        </>
      )}
    </form>
  );
}

/** The Custodian corrects an open report before any action is agreed. */
export function UpdateSupplierDiscrepancyForm({ report }: { report: SupplierDiscrepancy }) {
  const [result, formAction] = useActionState(updateSupplierDiscrepancyAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3 border-t pt-3">
      <input type="hidden" name="supplierDiscrepancyId" value={report.supplierDiscrepancyId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`sdr-qty-${report.supplierDiscrepancyId}`}>Affected quantity</Label>
          <Input
            id={`sdr-qty-${report.supplierDiscrepancyId}`}
            name="affectedQty"
            required
            inputMode="decimal"
            defaultValue={report.affectedQty}
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`sdr-problem-${report.supplierDiscrepancyId}`}>What is wrong</Label>
          <Input
            id={`sdr-problem-${report.supplierDiscrepancyId}`}
            name="problem"
            required
            minLength={3}
            maxLength={300}
            defaultValue={report.problem}
          />
        </div>
      </div>
      <FormMessage result={result} />
      <div>
        <SubmitButton>Save changes</SubmitButton>
      </div>
    </form>
  );
}

const commitmentLabels: Record<SupplierCommitmentAction, string> = {
  replace: "Replace",
  credit: "Credit",
  cancel: "Cancel the balance",
};

const commitmentHints: Record<SupplierCommitmentAction, string> = {
  replace:
    "The supplier will deliver replacements. Receiving an accepted follow-up delivery resolves the report.",
  credit: "The supplier credits the affected quantity. The report can be resolved once the credit is recorded.",
  cancel:
    "The supplier will not deliver the balance. Accounting cancels it, then the report can be resolved.",
};

const commitmentDateLabels: Record<SupplierCommitmentAction, string> = {
  replace: "Expected delivery date",
  credit: "Expected credit date",
  cancel: "Expected cancellation date",
};

/** Purchasing records what the supplier committed to (BR-SR-08). */
export function AgreeSupplierDiscrepancyForm({ report }: { report: SupplierDiscrepancy }) {
  const [agreedAction, setAgreedAction] = useState<SupplierCommitmentAction>("replace");
  const [result, formAction] = useActionState(agreeSupplierDiscrepancyAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3 border-t pt-3">
      <input type="hidden" name="supplierDiscrepancyId" value={report.supplierDiscrepancyId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`sdr-action-${report.supplierDiscrepancyId}`}>Supplier action</Label>
          <select
            id={`sdr-action-${report.supplierDiscrepancyId}`}
            name="agreedAction"
            required
            className={selectClass}
            value={agreedAction}
            onChange={(event) => setAgreedAction(event.target.value as SupplierCommitmentAction)}
          >
            {Object.entries(commitmentLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`sdr-committed-${report.supplierDiscrepancyId}`}>
            Committed quantity ({report.unit})
          </Label>
          <Input
            id={`sdr-committed-${report.supplierDiscrepancyId}`}
            name="committedQty"
            required
            inputMode="decimal"
            defaultValue={report.affectedQty}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`sdr-expected-${report.supplierDiscrepancyId}`}>
            {commitmentDateLabels[agreedAction]}
          </Label>
          <Input
            id={`sdr-expected-${report.supplierDiscrepancyId}`}
            name="expectedDeliveryDate"
            type="date"
            required
            defaultValue={today()}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{commitmentHints[agreedAction]}</p>
      <FormMessage result={result} />
      <div>
        <SubmitButton>Record supplier commitment</SubmitButton>
      </div>
    </form>
  );
}

/** Closes an agreed report once its commitment is met (BR-SR-08). */
export function ResolveSupplierDiscrepancyForm({ report }: { report: SupplierDiscrepancy }) {
  const [result, formAction] = useActionState(resolveSupplierDiscrepancyAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3 border-t pt-3">
      <input type="hidden" name="supplierDiscrepancyId" value={report.supplierDiscrepancyId} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`sdr-note-${report.supplierDiscrepancyId}`}>How it was resolved</Label>
        <Input
          id={`sdr-note-${report.supplierDiscrepancyId}`}
          name="note"
          required
          minLength={3}
          maxLength={300}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        A replacement or a cancelled balance can be resolved only once nothing is left on the
        purchase order line. A credit can be resolved once it is recorded.
      </p>
      <FormMessage result={result} />
      <div>
        <SubmitButton>Resolve report</SubmitButton>
      </div>
    </form>
  );
}
