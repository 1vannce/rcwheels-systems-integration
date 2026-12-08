import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { requireScreen } from "@/modules/core";
import { listLowStockItems } from "@/modules/inventory";
import { LowStockTable } from "@/modules/inventory/components/low-stock-table";
import { listOpenReorderPurchaseRequisitionsByItemService } from "@/modules/purchasing";
import { ReorderPrForm } from "@/modules/purchasing/components/reorder-pr-form";

export const metadata: Metadata = { title: "Low-stock review" };

export default async function LowStockPage() {
  const user = await requireScreen("inventory-low-stock-review");
  const isCustodian = user.role === "inventory_custodian";
  const [items, openReorderByItem] = await Promise.all([
    listLowStockItems(),
    isCustodian ? listOpenReorderPurchaseRequisitionsByItemService() : null,
  ]);

  return (
    <>
      <PageHeader
        title="Low-stock review"
        description="Items whose available stock is at or below their reorder point, with the open purchase orders and purchase requisitions that already cover them. The reorder point triggers this review; it is not an order quantity."
      />
      <LowStockTable items={items} />
      {isCustodian && openReorderByItem && (
        <ReorderPrForm
          items={items.map((item) => ({
            itemId: item.itemId,
            itemCode: item.itemCode,
            itemName: item.itemName,
            unit: item.unit,
            available: item.available,
            reorderPoint: item.reorderPoint,
            coverageQty: item.coverage.totalQty,
            openReorderPurchaseRequisitionId: openReorderByItem.get(item.itemId) ?? null,
          }))}
        />
      )}
    </>
  );
}
