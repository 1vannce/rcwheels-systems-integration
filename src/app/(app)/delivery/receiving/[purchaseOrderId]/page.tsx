import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DocumentAttachments } from "@/components/document-attachments";
import PageHeader from "@/components/page-header";
import {
  canUploadAttachment,
  ForbiddenError,
  listAttachments,
  requireRole,
  requireScreen,
} from "@/modules/core";
import {
  formatSupplierReceiptNumber,
  listSupplierReceiptsForOrder,
} from "@/modules/delivery";
import { ReceiveDeliveryForm } from "@/modules/delivery/components/receive-delivery-form";
import { compareQuantities } from "@/modules/inventory";
import { formatPoNumber, listPurchaseOrdersForReceivingService } from "@/modules/purchasing";

export const metadata: Metadata = { title: "Receive delivery" };

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

export default async function ReceiveDeliveryPage({
  params,
}: PageProps<"/delivery/receiving/[purchaseOrderId]">) {
  const user = await requireScreen("delivery-receipt-inspection");

  // Inspection is the Custodian's alone (BR-SR-03). The administrator can open
  // every screen, so it is turned away here.
  try {
    await requireRole(["inventory_custodian"], "supplier_receipt.receive");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      redirect("/forbidden");
    }

    throw error;
  }

  const purchaseOrderId = Number((await params).purchaseOrderId);

  if (!Number.isInteger(purchaseOrderId) || purchaseOrderId <= 0) {
    notFound();
  }

  // A PO leaves the queue when it closes. No 404 then, because this page
  // re-renders right after the delivery that closed it.
  const [orders, receipts] = await Promise.all([
    listPurchaseOrdersForReceivingService(user),
    listSupplierReceiptsForOrder(purchaseOrderId),
  ]);
  const order = orders.find((candidate) => candidate.purchaseOrderId === purchaseOrderId);
  const lines =
    order?.lines.filter((line) => compareQuantities(line.outstandingQty, "0") > 0) ?? [];
  const canUpload = canUploadAttachment(user.role, "supplier_receipt");
  const receiptsWithAttachments = await Promise.all(
    receipts.map(async (receipt) => ({
      receipt,
      attachments: await listAttachments({
        kind: "supplier_receipt",
        id: receipt.supplierReceiptId,
      }),
    })),
  );

  return (
    <>
      <PageHeader
        title={`Receive ${formatPoNumber(purchaseOrderId)}`}
        description={order?.supplierName}
      />
      <p>
        <Link href="/delivery/receiving" className="text-sm underline underline-offset-4">
          Back to the receiving queue
        </Link>
      </p>
      <ReceiveDeliveryForm purchaseOrderId={purchaseOrderId} lines={lines} />

      {receiptsWithAttachments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recorded deliveries</h2>
          <div className="space-y-4">
            {receiptsWithAttachments.map(({ receipt, attachments }) => (
              <div key={receipt.supplierReceiptId} className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {formatSupplierReceiptNumber(receipt.supplierReceiptId)} · DR{" "}
                      {receipt.deliveryReceiptNo}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {receipt.invoiceNo ? `Invoice ${receipt.invoiceNo} · ` : ""}
                      {receipt.deliveredByName
                        ? `Delivered by ${receipt.deliveredByName} · `
                        : ""}
                      Received by {receipt.receivedByName} on{" "}
                      {dateFormat.format(receipt.receivedAt)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 sm:items-end">
                    <Link
                      href={`/delivery/receipts/${receipt.supplierReceiptId}`}
                      className="text-sm font-medium underline underline-offset-4"
                    >
                      Open supplier receipt
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {receipt.signedAt ? "Signed" : "Unsigned"}
                    </span>
                  </div>
                </div>
                <DocumentAttachments
                  attachments={attachments}
                  targetKind="supplier_receipt"
                  targetId={receipt.supplierReceiptId}
                  returnPath={`/delivery/receiving/${purchaseOrderId}`}
                  canUpload={canUpload}
                  documentTypeOptions={[
                    "Delivery receipt",
                    "Supplier invoice",
                    "Damage photo",
                    "Supporting document",
                  ]}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
