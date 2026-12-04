import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { canUploadAttachment, listAttachments, requireScreen } from "@/modules/core";
import { listDiscrepancies } from "@/modules/delivery";
import { DiscrepancyTable } from "@/modules/delivery/components/discrepancy-table";

export const metadata: Metadata = { title: "Requester discrepancies" };

export default async function DiscrepancyReportsPage() {
  const user = await requireScreen("delivery-rdr");
  const discrepancies = await listDiscrepancies(user);
  const canResolve = user.role === "requisition_approver";
  const canUpload = canUploadAttachment(user.role, "internal_discrepancy");
  const attachmentEntries = await Promise.all(
    discrepancies.map(async (rdr) => [
      rdr.internalDiscrepancyId,
      await listAttachments({
        kind: "internal_discrepancy",
        id: rdr.internalDiscrepancyId,
      }),
    ] as const),
  );
  const attachmentsByRdrId = Object.fromEntries(attachmentEntries);

  return (
    <>
      <PageHeader
        title="Requester discrepancies"
        description={canResolve
            ? "Items requesters rejected on delivery. Approve a replacement or cancel the quantity."
            : "Items rejected on delivery and what was decided about them."}
      />
      <DiscrepancyTable
        discrepancies={discrepancies}
        canResolve={canResolve}
        attachmentsByRdrId={attachmentsByRdrId}
        canUploadAttachments={canUpload}
      />
    </>
  );
}
