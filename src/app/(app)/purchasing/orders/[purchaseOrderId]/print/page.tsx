import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { getPurchaseOrderPrintService } from "@/modules/purchasing";
import { PurchaseOrderSheet } from "@/modules/purchasing/components/purchase-order-sheet";

export const metadata: Metadata = { title: "Print purchase order" };

export default async function PurchaseOrderPrintPage({
  params,
}: { params: Promise<{ purchaseOrderId: string }> }) {
  const user = await requireUser();
  const purchaseOrderId = Number((await params).purchaseOrderId);

  if (!Number.isInteger(purchaseOrderId) || purchaseOrderId <= 0) {
    notFound();
  }

  const order = await getPurchaseOrderPrintService(user, purchaseOrderId);

  if (!order) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print purchase order" />
      </div>
      <PurchaseOrderSheet order={order} />
    </>
  );
}
