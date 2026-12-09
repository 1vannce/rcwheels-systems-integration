import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireUser } from "@/modules/core";
import { getReturnPrintService } from "@/modules/delivery";
import { ReturnSheet } from "@/modules/delivery/components/return-sheet";

export const metadata: Metadata = { title: "Print item return" };

export default async function ReturnPrintPage({
  params,
}: {
  params: Promise<{ returnId: string }>;
}) {
  const user = await requireUser();
  const returnId = Number((await params).returnId);

  if (!Number.isInteger(returnId) || returnId <= 0) {
    notFound();
  }

  const returnSheet = await getReturnPrintService(user, returnId);

  if (!returnSheet) {
    notFound();
  }

  return (
    <>
      <div className="print:hidden">
        <PrintButton label="Print item return" />
      </div>
      <ReturnSheet report={returnSheet} />
    </>
  );
}
