import { expect, it } from "vitest";

import {
  ApprovePurchaseOrderDto,
  CancelPurchaseOrderBalanceDto,
  CreatePurchaseOrderDto,
} from "./purchase-order.dto";

it("accepts a PO draft with unique lines and optional delivery terms", () => {
  const result = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    deliveryTerms: "Deliver to the main workshop bay",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "2.5",
        unitPrice: "1500.25",
      },
      {
        purchaseRequisitionLineId: "11",
        orderedQty: "1",
        unitPrice: "99",
      },
    ],
  });

  expect(result.success).toBe(true);
});

it("turns blank delivery terms into null", () => {
  const result = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    deliveryTerms: "   ",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
    ],
  });

  expect(result.success).toBe(true);
  expect(result.data?.deliveryTerms).toBeNull();
});

it("accepts an optional source quote id and rejects zero", () => {
  const base = {
    purchaseRequisitionId: "4",
    supplierId: "2",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
    ],
  };

  expect(
    CreatePurchaseOrderDto.safeParse({ ...base, sourceQuoteId: "7" }).success,
  ).toBe(true);
  expect(
    CreatePurchaseOrderDto.safeParse({ ...base, sourceQuoteId: "0" }).success,
  ).toBe(false);
});

it("defaults the delivery fee to zero and accepts a zero fee", () => {
  const missing = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
    ],
  });

  expect(missing.success).toBe(true);
  expect(missing.data?.deliveryFee).toBe("0.00");
  expect(missing.data?.discount).toBe("0.00");

  const free = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    deliveryFee: "0",
    discount: "0",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
    ],
  });

  expect(free.success).toBe(true);
  expect(free.data?.deliveryFee).toBe("0");
  expect(free.data?.discount).toBe("0");
});

it("accepts a discount and refuses a negative or over-precise one", () => {
  const accepted = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    discount: "25.00",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
    ],
  });

  expect(accepted.success).toBe(true);
  expect(accepted.data?.discount).toBe("25.00");

  for (const discount of ["-1", "10.001", "not-a-discount"]) {
    expect(
      CreatePurchaseOrderDto.safeParse({
        purchaseRequisitionId: "4",
        supplierId: "2",
        discount,
        lines: [
          {
            purchaseRequisitionLineId: "10",
            orderedQty: "1",
            unitPrice: "10",
          },
        ],
      }).success,
    ).toBe(false);
  }
});

it("refuses a negative or over-precise delivery fee", () => {
  for (const deliveryFee of ["-1", "10.001", "not-a-fee"]) {
    const result = CreatePurchaseOrderDto.safeParse({
      purchaseRequisitionId: "4",
      supplierId: "2",
      deliveryFee,
      discount: "0.00",
      lines: [
        {
          purchaseRequisitionLineId: "10",
          orderedQty: "1",
          unitPrice: "10",
        },
      ],
    });

    expect(result.success).toBe(false);
  }
});

it("refuses zero or negative quantities", () => {
  for (const orderedQty of ["0", "-1"]) {
    const result = CreatePurchaseOrderDto.safeParse({
      purchaseRequisitionId: "4",
      supplierId: "2",
      lines: [
        {
          purchaseRequisitionLineId: "10",
          orderedQty,
          unitPrice: "10",
        },
      ],
    });

    expect(result.success).toBe(false);
  }
});

it("refuses zero or negative unit prices", () => {
  for (const unitPrice of ["0", "-1"]) {
    const result = CreatePurchaseOrderDto.safeParse({
      purchaseRequisitionId: "4",
      supplierId: "2",
      lines: [
        {
          purchaseRequisitionLineId: "10",
          orderedQty: "1",
          unitPrice,
        },
      ],
    });

    expect(result.success).toBe(false);
  }
});

it("refuses duplicate purchase request lines", () => {
  const result = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    lines: [
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "1",
        unitPrice: "10",
      },
      {
        purchaseRequisitionLineId: "10",
        orderedQty: "2",
        unitPrice: "20",
      },
    ],
  });

  expect(result.success).toBe(false);
});

it("refuses an empty line list", () => {
  const result = CreatePurchaseOrderDto.safeParse({
    purchaseRequisitionId: "4",
    supplierId: "2",
    lines: [],
  });

  expect(result.success).toBe(false);
});

it("requires a budget reason when approving a purchase order", () => {
  expect(
    ApprovePurchaseOrderDto.safeParse({ purchaseOrderId: "4" }).success,
  ).toBe(false);
  expect(
    ApprovePurchaseOrderDto.safeParse({ purchaseOrderId: "4", reason: "  " })
      .success,
  ).toBe(false);
  expect(
    ApprovePurchaseOrderDto.safeParse({ purchaseOrderId: "4", reason: "no" })
      .success,
  ).toBe(false);
});

it("trims the approval budget reason", () => {
  const result = ApprovePurchaseOrderDto.safeParse({
    purchaseOrderId: "4",
    reason: "  Budget approved for the quarter.  ",
  });

  expect(result.success).toBe(true);
  expect(result.data?.reason).toBe("Budget approved for the quarter.");
});

it("refuses an approval reason over 300 characters", () => {
  const result = ApprovePurchaseOrderDto.safeParse({
    purchaseOrderId: "4",
    reason: "a".repeat(301),
  });

  expect(result.success).toBe(false);
});

it("requires and trims a cancellation reason", () => {
  expect(
    CancelPurchaseOrderBalanceDto.safeParse({ purchaseOrderId: "4" }).success,
  ).toBe(false);
  expect(
    CancelPurchaseOrderBalanceDto.safeParse({
      purchaseOrderId: "4",
      reason: "no",
    }).success,
  ).toBe(false);

  const result = CancelPurchaseOrderBalanceDto.safeParse({
    purchaseOrderId: "4",
    reason: "  Supplier cannot deliver the balance.  ",
  });

  expect(result.success).toBe(true);
  expect(result.data?.reason).toBe("Supplier cannot deliver the balance.");
});
