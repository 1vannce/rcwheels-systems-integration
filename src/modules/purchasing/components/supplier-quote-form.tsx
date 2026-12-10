"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { createSupplierQuoteAction } from "../actions/action.create-supplier-quote";
import { reviseSupplierQuoteAction } from "../actions/action.revise-supplier-quote";
import type {
  PurchaseRequisitionLineDto,
  SupplierEvaluationDto,
  SupplierQuoteDto,
} from "../types/purchasing.dto";

const selectClass = "field-control h-8";
const textareaClass = "field-control min-h-20 py-2";

function formatQuantity(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Records a new supplier offer, or appends a revised version of an existing
 * one. Revising never changes the supplier or the source PR.
 */
export function SupplierQuoteForm({
  purchaseRequisitionId,
  lines,
  suppliers,
  quote,
}: {
  purchaseRequisitionId: number;
  lines: PurchaseRequisitionLineDto[];
  suppliers: SupplierEvaluationDto[];
  quote: SupplierQuoteDto | null;
}) {
  const [result, formAction] = useActionState(
    quote ? reviseSupplierQuoteAction : createSupplierQuoteAction,
    null,
  );
  const quotedByLine = new Map(
    (quote?.lines ?? []).map((line) => [
      line.purchaseRequisitionLineId,
      line,
    ]),
  );
  const [supplierId, setSupplierId] = useState(
    quote ? String(quote.supplierId) : "",
  );
  const [deliveryTerms, setDeliveryTerms] = useState(
    quote?.deliveryTerms ?? "",
  );
  const [deliveryFee, setDeliveryFee] = useState(quote?.deliveryFee ?? "0.00");
  const [discount, setDiscount] = useState(quote?.discount ?? "0.00");
  const [leadTimeDays, setLeadTimeDays] = useState(
    quote?.leadTimeDays?.toString() ?? "",
  );
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    quote?.expectedDeliveryDate
      ? quote.expectedDeliveryDate.toISOString().slice(0, 10)
      : "",
  );
  const [availabilityNote, setAvailabilityNote] = useState(
    quote?.availabilityNote ?? "",
  );
  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      lines.map((line) => {
        const quoted = quotedByLine.get(line.purchaseRequisitionLineId);

        return [
          line.purchaseRequisitionLineId,
          quoted?.quotedQty ??
            (Number(line.remainingQty) > 0 ? line.remainingQty : ""),
        ];
      }),
    ),
  );
  const [prices, setPrices] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      lines.map((line) => [
        line.purchaseRequisitionLineId,
        quotedByLine.get(line.purchaseRequisitionLineId)?.unitPrice ?? "",
      ]),
    ),
  );

  const payload = lines
    .filter(
      (line) => Number(quantities[line.purchaseRequisitionLineId] ?? "0") > 0,
    )
    .map((line) => ({
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      quotedQty: quantities[line.purchaseRequisitionLineId] ?? "",
      unitPrice: prices[line.purchaseRequisitionLineId] ?? "",
    }));

  const goodsTotal = payload.reduce((sum, line) => {
    const quantity = Number(line.quotedQty);
    const price = Number(line.unitPrice);

    return sum + (Number.isNaN(quantity * price) ? 0 : quantity * price);
  }, 0);
  const fee = Number(deliveryFee);
  const discountAmount = Number(discount);
  const total =
    goodsTotal +
    (Number.isNaN(fee) ? 0 : fee) -
    (Number.isNaN(discountAmount) ? 0 : discountAmount);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-5 rounded-lg border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">
          {quote ? `Revise quote v${quote.versionNo}` : "Record a supplier quote"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {quote
            ? `Supplier: ${quote.supplierName}. Saving appends a new version; earlier versions stay in the history.`
            : "Quotes are offers. They never reserve stock, change the PR status, or authorize a purchase."}
        </p>
      </div>

      {quote ? (
        <input type="hidden" name="quoteId" value={quote.quoteId} />
      ) : (
        <input
          type="hidden"
          name="purchaseRequisitionId"
          value={purchaseRequisitionId}
        />
      )}
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />

      <div className="grid gap-4 sm:grid-cols-2">
        {quote ? (
          <div className="flex flex-col gap-1.5">
            <Label>Supplier</Label>
            <p className="field-control flex h-8 items-center text-sm font-medium">
              {quote.supplierName}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplierId">Supplier</Label>
            <select
              id="supplierId"
              name="supplierId"
              required
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              className={selectClass}
            >
              <option value="" disabled>
                Select a supplier
              </option>
              {suppliers.map((supplier) => (
                <option
                  key={supplier.supplierId}
                  value={supplier.supplierId}
                >
                  {supplier.supplierName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="deliveryTerms">Delivery terms</Label>
          <textarea
            id="deliveryTerms"
            name="deliveryTerms"
            rows={2}
            maxLength={300}
            className={textareaClass}
            value={deliveryTerms}
            onChange={(event) => setDeliveryTerms(event.target.value)}
            placeholder="Lead time, delivery arrangement, or other terms"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="deliveryFee">Delivery fee (₱)</Label>
          <Input
            id="deliveryFee"
            name="deliveryFee"
            value={deliveryFee}
            onChange={(event) => setDeliveryFee(event.target.value)}
            inputMode="decimal"
            className="text-right"
            placeholder="0.00"
          />
          <p className="text-xs text-muted-foreground">
            Enter 0 if delivery is free.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="discount">Discount (₱)</Label>
          <Input
            id="discount"
            name="discount"
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
            inputMode="decimal"
            className="text-right"
            placeholder="0.00"
          />
          <p className="text-xs text-muted-foreground">
            Enter 0 if there is no discount.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="leadTimeDays">Lead time (days)</Label>
          <Input
            id="leadTimeDays"
            name="leadTimeDays"
            type="number"
            min={0}
            max={365}
            value={leadTimeDays}
            onChange={(event) => setLeadTimeDays(event.target.value)}
            className="text-right"
            placeholder="e.g. 5"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="expectedDeliveryDate">Expected delivery</Label>
          <Input
            id="expectedDeliveryDate"
            name="expectedDeliveryDate"
            type="date"
            value={expectedDeliveryDate}
            onChange={(event) =>
              setExpectedDeliveryDate(event.target.value)
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="availabilityNote">Availability note</Label>
        <Input
          id="availabilityNote"
          name="availabilityNote"
          maxLength={300}
          value={availabilityNote}
          onChange={(event) => setAvailabilityNote(event.target.value)}
          placeholder="e.g. 2 of 4 available now"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="data-table">
          <thead>
            <tr>
              <th className="p-2 font-medium">Item</th>
              <th className="p-2 text-right font-medium">Requested</th>
              <th className="p-2 text-right font-medium">Remaining</th>
              <th className="p-2 text-right font-medium">Quoted qty</th>
              <th className="p-2 text-right font-medium">Unit price</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lines.map((line) => {
              const quantity =
                quantities[line.purchaseRequisitionLineId] ?? "";
              const price = prices[line.purchaseRequisitionLineId] ?? "";

              return (
                <tr key={line.purchaseRequisitionLineId}>
                  <td className="p-2">
                    <span className="font-medium">{line.itemCode}</span>{" "}
                    {line.itemName}{" "}
                    <span className="text-muted-foreground">
                      ({line.unit})
                    </span>
                  </td>
                  <td className="p-2 text-right tabular-nums">
                    {formatQuantity(line.requestedQty)}
                  </td>
                  <td className="p-2 text-right tabular-nums">
                    {formatQuantity(line.remainingQty)}
                  </td>
                  <td className="w-32 p-2 text-right">
                    <Input
                      aria-label={`Quoted quantity for ${line.itemName}`}
                      value={quantity}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [line.purchaseRequisitionLineId]:
                            event.target.value,
                        }))
                      }
                      inputMode="decimal"
                      className="text-right"
                      placeholder="0"
                    />
                  </td>
                  <td className="w-36 p-2 text-right">
                    <Input
                      aria-label={`Unit price for ${line.itemName}`}
                      value={price}
                      onChange={(event) =>
                        setPrices((current) => ({
                          ...current,
                          [line.purchaseRequisitionLineId]:
                            event.target.value,
                        }))
                      }
                      inputMode="decimal"
                      className="text-right"
                      placeholder="0.00"
                      required={Number(quantity) > 0}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Quoted total (goods + delivery − discount):{" "}
          <span className="font-semibold tabular-nums text-foreground">
            {formatMoney(total)}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          Leave a line blank to leave it out of this quote.
        </p>
      </div>

      <FormMessage result={result} />

      <div className="flex items-center gap-3">
        <SubmitButton>
          {quote ? "Save new version" : "Record quote"}
        </SubmitButton>
        <Button
          type="button"
          variant="outline"
          render={
            <Link
              href={`/purchasing/requisitions/${purchaseRequisitionId}`}
            />
          }
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
