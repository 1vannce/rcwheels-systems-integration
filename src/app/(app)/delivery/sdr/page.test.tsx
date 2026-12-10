import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  requireScreen: vi.fn(),
  listSupplierDiscrepancies: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/components/page-header", () => ({ default: () => null }));
vi.mock("@/modules/core", () => ({
  canUploadAttachment: () => false,
  listAttachments: vi.fn(),
  requireScreen: mocks.requireScreen,
}));
vi.mock("@/modules/delivery", () => ({
  listSupplierDiscrepancies: mocks.listSupplierDiscrepancies,
}));
vi.mock("@/modules/delivery/components/supplier-discrepancy-forms", () => ({
  CreateSupplierDiscrepancyForm: () => null,
}));
vi.mock("@/modules/delivery/components/supplier-discrepancy-list", () => ({
  SupplierDiscrepancyList: () => null,
}));
vi.mock("@/modules/purchasing", () => ({
  formatPoNumber: (id: number) => `PO-${id}`,
  listPurchaseOrdersForDiscrepancyService: vi.fn(),
}));

import SupplierDiscrepancyReportsPage from "./page";

describe("SupplierDiscrepancyReportsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireScreen.mockResolvedValue({ userId: 1, role: "system_administrator" });
    mocks.listSupplierDiscrepancies.mockResolvedValue([]);
  });

  it("allows the System Administrator to view reports without lifecycle actions", async () => {
    const page = await SupplierDiscrepancyReportsPage();

    expect(page).toBeTruthy();
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.listSupplierDiscrepancies).toHaveBeenCalled();
  });
});
