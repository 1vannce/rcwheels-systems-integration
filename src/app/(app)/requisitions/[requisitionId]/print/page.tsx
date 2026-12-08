import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { canReadRequisitionThroughPurchaseService } from "@/modules/purchasing";
import { getRequisitionPrintService } from "@/modules/requisition";
import { RequisitionFormSheet } from "@/modules/requisition/components/requisition-form-sheet";

export const metadata: Metadata = { title: "Print requisition" };

export default async function RequisitionPrintPage({
  params,
}: { params: Promise<{ requisitionId: string }> }) {
  const user = await requireUser();
  const requisitionId = Number((await params).requisitionId);

  if (!Number.isInteger(requisitionId) || requisitionId <= 0) {
    notFound();
  }

  const linkedPurchaseAccess = await canReadRequisitionThroughPurchaseService(
    user,
    requisitionId,
  );
  const request = await getRequisitionPrintService(
    user,
    requisitionId,
    linkedPurchaseAccess,
  );

  if (!request) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print requisition" />
      </div>
      <RequisitionFormSheet request={request} />
    </>
  );
}
