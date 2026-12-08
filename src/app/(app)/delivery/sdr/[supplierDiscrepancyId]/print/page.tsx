import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { getSupplierDiscrepancyPrintService } from "@/modules/delivery";
import { SupplierDiscrepancySheet } from "@/modules/delivery/components/supplier-discrepancy-sheet";

export const metadata: Metadata = { title: "Print supplier discrepancy report" };

export default async function SupplierDiscrepancyPrintPage({
  params,
}: {
  params: Promise<{ supplierDiscrepancyId: string }>;
}) {
  const user = await requireUser();
  const supplierDiscrepancyId = Number((await params).supplierDiscrepancyId);

  if (!Number.isInteger(supplierDiscrepancyId) || supplierDiscrepancyId <= 0) {
    notFound();
  }

  const report = await getSupplierDiscrepancyPrintService(
    user,
    supplierDiscrepancyId,
  );

  if (!report) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print discrepancy report" />
      </div>
      <SupplierDiscrepancySheet report={report} />
    </>
  );
}
