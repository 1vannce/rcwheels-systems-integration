import "server-only";

import { db } from "@/db";

import type { LowStockItem } from "../types/reorder.type";
import { listItemsWithStock } from "./item.service";
import { compareQuantities } from "./quantity.service";
import { getReorderCoverage } from "./reorder.service";

const ZERO = "0.000";

/**
 * Items whose available stock is at or below a set reorder point, with the open
 * PR and PO coverage the Custodian checks before raising a reorder PR. Derived
 * on every read: an item leaves the list once available rises above its point.
 * A reorder point of zero means none is set (BR-IN-43).
 */
export async function listLowStockItems(): Promise<LowStockItem[]> {
  const items = await listItemsWithStock();
  const low = items.filter(
    (item) =>
      compareQuantities(item.reorderPoint, ZERO) > 0 &&
      compareQuantities(item.available, item.reorderPoint) <= 0,
  );

  // Two small queries per low item; bounded by the low-stock list size.
  return Promise.all(
    low.map(async (item) => ({
      itemId: item.itemId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      unit: item.unit,
      usable: item.usable,
      reserved: item.reserved,
      available: item.available,
      reorderPoint: item.reorderPoint,
      isIncomplete: item.isIncomplete,
      coverage: await getReorderCoverage(db, item.itemId),
    })),
  );
}
