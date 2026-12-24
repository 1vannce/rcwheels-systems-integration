import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { PurchaseOrderDto } from "../types/purchasing.dto";
import { AccountingReviewQueue } from "./accounting-review-queue";

const order: PurchaseOrderDto = {
  purchaseOrderId: 3,
  supplierId: 1,
  supplierName: "Demo Supplier",
  preparedBy: 2,
  preparedByName: "Purchasing Staff",
  approvedBy: null,
  approvedByName: null,
  orderedAt: null,
  approvedAt: null,
  status: "pending_approval",
  currentVersion: 1,
  deliveryTerms: null,
  deliveryFee: "800.00",
  discount: "0.00",
  supplierConfirmedAt: null,
  cancelledBy: null,
  cancelledByName: null,
  cancelledAt: null,
  cancellationReason: null,
  lines: [
    {
      purchaseOrderLineId: 8,
      purchaseOrderId: 3,
      purchaseRequisitionId: 4,
      purchaseRequisitionLineId: 5,
      requisitionLineId: null,
      itemId: 6,
      itemCode: "BP-1",
      itemName: "Brake pads",
      unit: "set",
      orderedQty: "8",
      unitPrice: "800.00",
      cancelledQty: "0.000",
      acceptedQty: "0.000",
      outstandingQty: "8.000",
    },
  ],
};

function renderQueue() {
  return renderToStaticMarkup(createElement(AccountingReviewQueue, { orders: [order] }));
}

describe("AccountingReviewQueue", () => {
  it("shows the delivery fee and includes it in the total", () => {
    const markup = renderQueue();

    expect(markup).toContain("Delivery fee");
    expect(markup).toContain("7,200.00");
  });

  it("shows the discount and subtracts it from the total", () => {
    const markup = renderToStaticMarkup(
      createElement(AccountingReviewQueue, {
        orders: [{ ...order, discount: "50.00" }],
      }),
    );

    expect(markup).toContain("Discount");
    expect(markup).toContain(">50.00<");
    expect(markup).toContain("7,150.00");
  });

  it("requires opening the PO detail before Accounting can decide", () => {
    expect(renderQueue()).not.toContain("Approve purchase order");
  });
});
