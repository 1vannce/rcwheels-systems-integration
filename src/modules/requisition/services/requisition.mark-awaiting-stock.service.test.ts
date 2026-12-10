import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  lockRequisition: vi.fn(),
  findRequisitionLines: vi.fn(),
  updateRequisitionStatus: vi.fn(),
  insertRequisitionStatusHistory: vi.fn(),
}));

vi.mock("../repositories/requisition.repository", () => repository);
vi.mock("@/modules/core", () => {
  class BlockedActionError extends Error {}

  return {
    BlockedActionError,
    notifyRoles: vi.fn(),
    recordAudit: vi.fn(),
    runBusinessEvent: (_actorUserId: number, work: (tx: object) => unknown) => work({}),
  };
});
vi.mock("@/modules/inventory", () => ({
  compareQuantities: (left: string, right: string) => Number(left) - Number(right),
}));

import { markAwaitingStockService } from "./requisition.mark-awaiting-stock.service";

describe("markAwaitingStockService", () => {
  const actor = {
    userId: 3,
    email: "custodian@rcwheels.test",
    fullName: "Test Custodian",
    role: "inventory_custodian" as const,
    approverId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository.lockRequisition.mockResolvedValue({ requisitionId: 42, status: "approved" });
  });

  it("does not move an RF with existing reservations to Awaiting Stock", async () => {
    repository.findRequisitionLines.mockResolvedValue([
      {
        requisitionLineId: 7,
        itemId: 11,
        reservableQty: "0.000",
        availableStock: "0.000",
        reservedQty: "4.000",
      },
    ]);

    await expect(markAwaitingStockService(actor, 42)).rejects.toThrow(/reserved/i);
    expect(repository.updateRequisitionStatus).not.toHaveBeenCalled();
    expect(repository.insertRequisitionStatusHistory).not.toHaveBeenCalled();
  });
});
