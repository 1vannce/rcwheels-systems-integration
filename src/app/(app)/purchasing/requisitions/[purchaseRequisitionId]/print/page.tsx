import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import {
  getPurchaseRequisitionPrintService,
} from "@/modules/purchasing";
import { PurchaseRequisitionSheet } from "@/modules/purchasing/components/purchase-requisition-sheet";

export const metadata: Metadata = { title: "Print purchase request" };

export default async function PurchaseRequisitionPrintPage({
  params,
}: { params: Promise<{ purchaseRequisitionId: string }> }) {
  const user = await requireUser();
  const purchaseRequisitionId = Number((await params).purchaseRequisitionId);

  if (!Number.isInteger(purchaseRequisitionId) || purchaseRequisitionId <= 0) {
    notFound();
  }

  const request = await getPurchaseRequisitionPrintService(
    user,
    purchaseRequisitionId,
  );

  if (!request) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print purchase request" />
      </div>
      <PurchaseRequisitionSheet request={request} />
    </>
  );
}
