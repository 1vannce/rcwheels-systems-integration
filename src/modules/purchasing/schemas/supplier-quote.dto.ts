import { z } from "zod";

// Action input for supplier quotes on an open purchase request. The browser
// supplies the supplier, terms, and line prices; the service resolves the PR
// and item relationships from the database.

const id = z.coerce.number().int().positive();

/** numeric(14, 3), above zero. */
const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,11}(\.\d{1,3})?$/, "Enter a quantity with up to 3 decimal places.")
  .refine((value) => Number(value) > 0, {
    message: "Enter a quantity above zero.",
  });

/** numeric(12, 2), above zero. */
const unitPrice = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a price with up to 2 decimal places.")
  .refine((value) => Number(value) > 0, {
    message: "Enter a unit price above zero.",
  });

/** numeric(12, 2), zero or above. Free delivery is valid. */
const deliveryFee = z
  .preprocess(
    (value) =>
      value === null ||
      (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    z
      .string()
      .trim()
      .regex(
        /^\d{1,10}(\.\d{1,2})?$/,
        "Enter a delivery fee with up to 2 decimal places.",
      )
      .optional(),
  )
  .transform((value) => value ?? "0.00");

/** numeric(12, 2), zero or above. No discount is valid. */
const discount = z
  .preprocess(
    (value) =>
      value === null ||
      (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    z
      .string()
      .trim()
      .regex(
        /^\d{1,10}(\.\d{1,2})?$/,
        "Enter a discount with up to 2 decimal places.",
      )
      .optional(),
  )
  .transform((value) => value ?? "0.00");

function optionalText(maxLength: number, label: string) {
  return z
    .string()
    .trim()
    .max(maxLength, `Use at most ${maxLength} characters for the ${label}.`)
    .optional()
    .transform((value) => (value ? value : null));
}

/** A blank form field becomes undefined, then null, never a negative day. */
const optionalLeadTimeDays = z
  .preprocess(
    (value) =>
      value === null ||
      (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    z.coerce
      .number()
      .int("Enter lead time in whole days.")
      .min(0, "Lead time cannot be negative.")
      .max(365, "Use 365 days or fewer.")
      .optional(),
  )
  .transform((value) => value ?? null);

/** The supplier's confirmed date. Blank means not confirmed yet. */
const optionalExpectedDeliveryDate = z
  .preprocess(
    (value) =>
      value === null ||
      (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    z.iso.date("Enter a valid delivery date.").optional(),
  )
  .transform((value) => (value ? new Date(value) : null));

const quoteLines = z
  .array(
    z.object({
      purchaseRequisitionLineId: id,
      quotedQty: quantity,
      unitPrice,
    }),
  )
  .min(1, "Add at least one item to the quote.")
  .max(50, "A quote can have at most 50 lines.")
  .superRefine((lines, ctx) => {
    const seen = new Set<number>();

    for (const [index, entry] of lines.entries()) {
      if (seen.has(entry.purchaseRequisitionLineId)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "purchaseRequisitionLineId"],
          message: "Each purchase request line may appear only once on a quote.",
        });
      }

      seen.add(entry.purchaseRequisitionLineId);
    }
  });

const quoteHeader = {
  deliveryTerms: optionalText(300, "delivery terms"),
  deliveryFee,
  discount,
  leadTimeDays: optionalLeadTimeDays,
  expectedDeliveryDate: optionalExpectedDeliveryDate,
  availabilityNote: optionalText(300, "availability note"),
};

/** Record a new supplier offer on an open PR. */
export const CreateSupplierQuoteDto = z.object({
  purchaseRequisitionId: id,
  supplierId: id,
  ...quoteHeader,
  lines: quoteLines,
});

export type CreateSupplierQuoteDto = z.infer<typeof CreateSupplierQuoteDto>;

/**
 * Record a revised offer. The service loads the stored quote for its PR and
 * supplier, then inserts the next version; the browser cannot move a quote to
 * another PR or supplier.
 */
export const ReviseSupplierQuoteDto = z.object({
  quoteId: id,
  ...quoteHeader,
  lines: quoteLines,
});

export type ReviseSupplierQuoteDto = z.infer<typeof ReviseSupplierQuoteDto>;
