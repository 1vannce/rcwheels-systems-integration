import { describe, expect, it } from "vitest";

import {
  CreateSupplierQuoteDto,
  ReviseSupplierQuoteDto,
} from "./supplier-quote.dto";

const validCreate = {
  purchaseRequisitionId: "4",
  supplierId: "2",
  deliveryTerms: "  Delivered within 5 days  ",
  deliveryFee: "150.00",
  discount: "0.00",
  leadTimeDays: "5",
  expectedDeliveryDate: "2026-12-20",
  availabilityNote: "",
  lines: [
    {
      purchaseRequisitionLineId: "11",
      quotedQty: "3",
      unitPrice: "1500.50",
    },
  ],
};

describe("supplier quote DTO schemas", () => {
  it("parses a create payload and normalizes the header", () => {
    const parsed = CreateSupplierQuoteDto.parse(validCreate);

    expect(parsed).toEqual({
      purchaseRequisitionId: 4,
      supplierId: 2,
      deliveryTerms: "Delivered within 5 days",
      deliveryFee: "150.00",
      discount: "0.00",
      leadTimeDays: 5,
      expectedDeliveryDate: new Date("2026-12-20"),
      availabilityNote: null,
      lines: [
        {
          purchaseRequisitionLineId: 11,
          quotedQty: "3",
          unitPrice: "1500.50",
        },
      ],
    });
  });

  it("treats blank optional header fields as null", () => {
    const parsed = CreateSupplierQuoteDto.parse({
      ...validCreate,
      deliveryTerms: "",
      deliveryFee: "",
      discount: "0.00",
      leadTimeDays: "",
      expectedDeliveryDate: "",
    });

    expect(parsed.deliveryTerms).toBeNull();
    expect(parsed.deliveryFee).toBe("0.00");
    expect(parsed.leadTimeDays).toBeNull();
    expect(parsed.expectedDeliveryDate).toBeNull();

    const parsedNull = CreateSupplierQuoteDto.parse({
      ...validCreate,
      leadTimeDays: null,
      expectedDeliveryDate: null,
    });

    expect(parsedNull.leadTimeDays).toBeNull();
    expect(parsedNull.expectedDeliveryDate).toBeNull();
  });

  it("requires at least one quote line", () => {
    expect(
      CreateSupplierQuoteDto.safeParse({ ...validCreate, lines: [] }).success,
    ).toBe(false);
  });

  it("rejects a repeated purchase request line", () => {
    expect(
      CreateSupplierQuoteDto.safeParse({
        ...validCreate,
        lines: [
          {
            purchaseRequisitionLineId: "11",
            quotedQty: "1",
            unitPrice: "10",
          },
          {
            purchaseRequisitionLineId: "11",
            quotedQty: "2",
            unitPrice: "10",
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects zero or negative quantities and prices", () => {
    for (const quotedQty of ["0", "-1", "0.000"]) {
      expect(
        CreateSupplierQuoteDto.safeParse({
          ...validCreate,
          lines: [
            {
              purchaseRequisitionLineId: "11",
              quotedQty,
              unitPrice: "10",
            },
          ],
        }).success,
      ).toBe(false);
    }

    for (const unitPrice of ["0", "-1", "0.00"]) {
      expect(
        CreateSupplierQuoteDto.safeParse({
          ...validCreate,
          lines: [
            {
              purchaseRequisitionLineId: "11",
              quotedQty: "1",
              unitPrice,
            },
          ],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects more decimal places than the numeric columns allow", () => {
    expect(
      CreateSupplierQuoteDto.safeParse({
        ...validCreate,
        lines: [
          {
            purchaseRequisitionLineId: "11",
            quotedQty: "1.0001",
            unitPrice: "10",
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      CreateSupplierQuoteDto.safeParse({
        ...validCreate,
        lines: [
          {
            purchaseRequisitionLineId: "11",
            quotedQty: "1",
            unitPrice: "10.001",
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects a negative or over-precise delivery fee", () => {
    for (const deliveryFee of ["-1", "10.001", "not-a-fee"]) {
      expect(
        CreateSupplierQuoteDto.safeParse({ ...validCreate, deliveryFee })
          .success,
      ).toBe(false);
    }
  });

  it("defaults the discount to zero and accepts a discount", () => {
    expect(
      CreateSupplierQuoteDto.parse({ ...validCreate, discount: undefined })
        .discount,
    ).toBe("0.00");
    expect(
      CreateSupplierQuoteDto.parse({ ...validCreate, discount: "25.00" })
        .discount,
    ).toBe("25.00");
  });

  it("rejects a negative or over-precise discount", () => {
    for (const discount of ["-1", "10.001", "not-a-discount"]) {
      expect(
        CreateSupplierQuoteDto.safeParse({ ...validCreate, discount }).success,
      ).toBe(false);
    }
  });

  it("rejects a negative or fractional lead time", () => {
    for (const leadTimeDays of ["-1", "1.5", "366"]) {
      expect(
        CreateSupplierQuoteDto.safeParse({ ...validCreate, leadTimeDays })
          .success,
      ).toBe(false);
    }
  });

  it("rejects an invalid expected delivery date", () => {
    expect(
      CreateSupplierQuoteDto.safeParse({
        ...validCreate,
        expectedDeliveryDate: "not-a-date",
      }).success,
    ).toBe(false);
  });

  it("requires a positive quote id when revising", () => {
    const revision = {
      deliveryTerms: validCreate.deliveryTerms,
      leadTimeDays: validCreate.leadTimeDays,
      expectedDeliveryDate: validCreate.expectedDeliveryDate,
      availabilityNote: validCreate.availabilityNote,
    };

    expect(
      ReviseSupplierQuoteDto.safeParse({
        ...revision,
        quoteId: "0",
        lines: validCreate.lines,
      }).success,
    ).toBe(false);
    expect(
      ReviseSupplierQuoteDto.safeParse({
        ...revision,
        quoteId: "7",
        lines: validCreate.lines,
      }).success,
    ).toBe(true);
  });
});
