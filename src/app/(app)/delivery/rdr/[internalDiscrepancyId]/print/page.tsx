import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { getRequesterDiscrepancyPrintService } from "@/modules/delivery";
import { RequesterDiscrepancySheet } from "@/modules/delivery/components/requester-discrepancy-sheet";

export const metadata: Metadata = { title: "Print requester discrepancy report" };

export default async function RequesterDiscrepancyPrintPage({
  params,
}: {
  params: Promise<{ internalDiscrepancyId: string }>;
}) {
  const user = await requireUser();
  const internalDiscrepancyId = Number((await params).internalDiscrepancyId);

  if (!Number.isInteger(internalDiscrepancyId) || internalDiscrepancyId <= 0) {
    notFound();
  }

  const report = await getRequesterDiscrepancyPrintService(
    user,
    internalDiscrepancyId,
  );

  if (!report) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print discrepancy report" />
      </div>
      <RequesterDiscrepancySheet report={report} />
    </>
  );
}
