import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  requireRole: vi.fn(),
  createPurchaseOrder: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/modules/core", () => ({
  actionFailure: (error: unknown) => ({ ok: false, error: String(error) }),
  requireRole: mocks.requireRole,
}));
vi.mock("../services/purchase-order.create.service", () => ({
  createPurchaseOrderService: mocks.createPurchaseOrder,
}));

import { createPurchaseOrderAction } from "./action.create-purchase-order";

function validForm() {
  const formData = new FormData();
  formData.set("purchaseRequisitionId", "1");
  formData.set("supplierId", "2");
  formData.set("sourceQuoteId", "2");
  formData.set("deliveryFee", "0.00");
  formData.set("discount", "0.00");
  formData.set(
    "lines",
    JSON.stringify([
      { purchaseRequisitionLineId: 1, orderedQty: "2", unitPrice: "1650.00" },
    ]),
  );
  return formData;
}

describe("createPurchaseOrderAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({ userId: 5, role: "purchasing_staff" });
    mocks.createPurchaseOrder.mockResolvedValue({ purchaseOrderId: 7 });
  });

  it("opens the new PO instead of leaving the emptied form on screen", async () => {
    await createPurchaseOrderAction(null, validForm());

    expect(mocks.createPurchaseOrder).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/purchasing/orders");
    expect(mocks.redirect).toHaveBeenCalledWith("/purchasing/orders/7");
  });

  it("stays on the form with the message when the input is invalid", async () => {
    const formData = validForm();
    formData.set("lines", "[]");

    const result = await createPurchaseOrderAction(null, formData);

    expect(result).toEqual({
      ok: false,
      error: "Add at least one item to the purchase order.",
    });
    expect(mocks.createPurchaseOrder).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
