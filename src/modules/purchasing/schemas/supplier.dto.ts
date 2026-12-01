import { z } from "zod";

const supplierId = z.coerce.number().int().positive("Select a valid supplier.");

function optionalText(maxLength: number, label: string) {
  return z
    .string()
    .trim()
    .max(maxLength, `Use at most ${maxLength} characters for the ${label}.`)
    .optional()
    .transform((value) => (value ? value : null));
}

/** Create DTO for adding a supplier (BR-PU-04). */
export const CreateSupplierDto = z.object({
  supplierName: z
    .string()
    .trim()
    .min(2, "Enter a supplier name of at least 2 characters.")
    .max(120, "Use at most 120 characters for the supplier name."),
  contactPerson: optionalText(120, "contact person"),
  contactDetails: optionalText(200, "contact details"),
  address: optionalText(300, "address"),
});

export type CreateSupplierDto = z.infer<typeof CreateSupplierDto>;

/** Update DTO for editing an existing supplier (BR-PU-04). */
export const UpdateSupplierDto = CreateSupplierDto.extend({
  supplierId,
});

export type UpdateSupplierDto = z.infer<typeof UpdateSupplierDto>;
