import { describe, expect, it } from "vitest";

import {
  ReceiveSupplierDeliverySchema,
  SignSupplierReceiptSchema,
} from "./delivery.schema";

const delivery = {
  purchaseOrderId: "12",
  deliveryReceiptNo: "DR-3001",
  invoiceNo: "",
  lines: [
    {
      purchaseOrderLineId: "3",
      deliveredQty: "10",
      acceptedQty: "6",
      rejectedQty: "4",
      inspectionNotes: "Two tires have a cut sidewall.",
    },
  ],
};

describe("ReceiveSupplierDeliverySchema", () => {
  it("accepts a delivery without the optional delivered-by name", () => {
    const parsed = ReceiveSupplierDeliverySchema.safeParse(delivery);

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.deliveredByName).toBeUndefined();
  });

  it("keeps the supplier representative's name when it is given", () => {
    const parsed = ReceiveSupplierDeliverySchema.safeParse({
      ...delivery,
      deliveredByName: "Rey Delgado",
    });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.deliveredByName).toBe("Rey Delgado");
  });

  it("rejects a delivered-by name over 120 characters", () => {
    const parsed = ReceiveSupplierDeliverySchema.safeParse({
      ...delivery,
      deliveredByName: "a".repeat(121),
    });

    expect(parsed.success).toBe(false);
  });
});

describe("SignSupplierReceiptSchema", () => {
  it("accepts a positive receipt id", () => {
    expect(SignSupplierReceiptSchema.safeParse({ supplierReceiptId: "8" }).success).toBe(
      true,
    );
  });

  it("rejects a zero receipt id", () => {
    expect(SignSupplierReceiptSchema.safeParse({ supplierReceiptId: "0" }).success).toBe(
      false,
    );
  });
});
