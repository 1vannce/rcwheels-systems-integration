import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  requireRole: vi.fn(),
  submitRequisition: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/modules/core", () => ({
  actionFailure: (error: unknown) => ({ ok: false, error: String(error) }),
  requireRole: mocks.requireRole,
}));
vi.mock("../services/requisition.submit.service", () => ({
  submitRequisitionService: mocks.submitRequisition,
}));

import { submitRequisitionAction } from "./action.submit-requisition";

function validForm() {
  const formData = new FormData();
  formData.set("purpose", "Brake repair");
  formData.set("deliveryDate", "2099-03-01");
  formData.set("deliveryLocation", "Main Workshop");
  formData.set("isUrgent", "false");
  formData.set("lines", JSON.stringify([{ itemId: 6, requestedQty: "2" }]));
  return formData;
}

describe("submitRequisitionAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({ userId: 9, role: "requester" });
    mocks.submitRequisition.mockResolvedValue({ requisitionId: 42 });
  });

  it("opens the submitted RF instead of leaving the form on the next number", async () => {
    await submitRequisitionAction(null, validForm());

    expect(mocks.revalidatePath).toHaveBeenCalledWith("/requisitions/my-requests");
    expect(mocks.redirect).toHaveBeenCalledWith("/requisitions/42");
  });
});
