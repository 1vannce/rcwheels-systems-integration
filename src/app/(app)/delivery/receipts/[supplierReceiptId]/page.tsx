import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { DocumentAttachments } from "@/components/document-attachments";
import PageHeader from "@/components/page-header";
import { FormMessage } from "@/components/ui/form-message";
import {
  canUploadAttachment,
  ForbiddenError,
  listAttachments,
  requireRole,
  requireUser,
} from "@/modules/core";
import {
  formatSupplierReceiptNumber,
  getSupplierReceiptDetailService,
  supplierReceiptViewRoles,
} from "@/modules/delivery";
import { PrintReceiptButton } from "@/modules/delivery/components/print-receipt-button";
import { SignSupplierReceiptButton } from "@/modules/delivery/components/sign-supplier-receipt-button";
import { SupplierReceiptSheet } from "@/modules/delivery/components/supplier-receipt-sheet";
import { formatPoNumber } from "@/modules/purchasing";

export const metadata: Metadata = { title: "Supplier receipt" };

export default async function SupplierReceiptPage({
  params,
  searchParams,
}: PageProps<"/delivery/receipts/[supplierReceiptId]">) {
  const user = await requireUser();

  try {
    await requireRole(supplierReceiptViewRoles, "supplier_receipt.view");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      redirect("/forbidden");
    }

    throw error;
  }

  const supplierReceiptId = Number((await params).supplierReceiptId);

  if (!Number.isInteger(supplierReceiptId) || supplierReceiptId <= 0) {
    notFound();
  }

  const query = (await searchParams) ?? {};
  const recorded = query.recorded === "1";

  const [receipt, attachments] = await Promise.all([
    getSupplierReceiptDetailService(user, supplierReceiptId),
    listAttachments({ kind: "supplier_receipt", id: supplierReceiptId }),
  ]);

  if (!receipt) {
    notFound();
  }

  const canSign = user.role === "inventory_custodian" && receipt.signedAt === null;
  const canUpload = canUploadAttachment(user.role, "supplier_receipt");
  const receiptNumber = formatSupplierReceiptNumber(receipt.supplierReceiptId);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={receiptNumber}
          description={`Supplier receipt for PO ${formatPoNumber(
            receipt.purchaseOrderId,
          )} · ${receipt.supplier.supplierName}`}
          back={{
            href: `/delivery/receiving/${receipt.purchaseOrderId}`,
            label: "Back to receiving",
          }}
          actions={<PrintReceiptButton />}
        />
      </div>

      {recorded && (
        <div className="print:hidden">
          <FormMessage
            result={{
              ok: true,
              message:
                "Delivery recorded. Review the supplier receipt, then sign it and print the signed copy.",
            }}
          />
        </div>
      )}

      {canSign && <SignSupplierReceiptButton supplierReceiptId={receipt.supplierReceiptId} />}

      <SupplierReceiptSheet receipt={receipt} />

      <div className="print:hidden">
        <DocumentAttachments
          attachments={attachments}
          targetKind="supplier_receipt"
          targetId={receipt.supplierReceiptId}
          returnPath={`/delivery/receipts/${receipt.supplierReceiptId}`}
          canUpload={canUpload}
          documentTypeOptions={[
            "Delivery receipt",
            "Supplier invoice",
            "Damage photo",
            "Supporting document",
          ]}
        />
      </div>
    </>
  );
}
