import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { requireScreen } from "@/modules/core";
import { listLowStockItems } from "@/modules/inventory";
import { LowStockTable } from "@/modules/inventory/components/low-stock-table";

export const metadata: Metadata = { title: "Low-stock review" };

export default async function LowStockPage() {
  await requireScreen("inventory-low-stock-review");
  const items = await listLowStockItems();

  return (
    <>
      <PageHeader
        title="Low-stock review"
        description="Items whose available stock is at or below their reorder point, with the open purchase orders and purchase requests that already cover them. The reorder point triggers this review; it is not an order quantity."
      />
      <LowStockTable items={items} />
    </>
  );
}
