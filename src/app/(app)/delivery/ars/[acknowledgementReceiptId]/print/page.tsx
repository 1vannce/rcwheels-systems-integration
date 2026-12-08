import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { canReadRequisitionThroughPurchaseService } from "@/modules/purchasing";
import {
  getAcknowledgementReceiptPrintService,
  getAcknowledgementReceiptRequisitionIdService,
} from "@/modules/requisition";
import { AcknowledgementReceiptSheet } from "@/modules/requisition/components/acknowledgement-receipt-sheet";

export const metadata: Metadata = { title: "Print acknowledgement receipt" };

export default async function AcknowledgementReceiptPrintPage({
  params,
}: { params: Promise<{ acknowledgementReceiptId: string }> }) {
  const user = await requireUser();
  const acknowledgementReceiptId = Number(
    (await params).acknowledgementReceiptId,
  );

  if (!Number.isInteger(acknowledgementReceiptId) || acknowledgementReceiptId <= 0) {
    notFound();
  }

  const requisitionId = await getAcknowledgementReceiptRequisitionIdService(
    acknowledgementReceiptId,
  );
  const linkedPurchaseAccess =
    requisitionId === null
      ? false
      : await canReadRequisitionThroughPurchaseService(user, requisitionId);
  const receipt = await getAcknowledgementReceiptPrintService(
    user,
    acknowledgementReceiptId,
    linkedPurchaseAccess,
  );

  if (!receipt) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print acknowledgement receipt" />
      </div>
      <AcknowledgementReceiptSheet receipt={receipt} />
    </>
  );
}
