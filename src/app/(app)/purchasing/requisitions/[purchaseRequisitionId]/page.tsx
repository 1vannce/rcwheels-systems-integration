import type { Metadata } from "next";
import { notFound } from "next/navigation";

import PageHeader from "@/components/page-header";
import { requireScreen, requireUser } from "@/modules/core";
import {
  formatPrNumber,
  getPurchaseRequisitionWorkspaceService,
} from "@/modules/purchasing";
import { PurchaseRequisitionWorkspace } from "@/modules/purchasing/components/purchase-requisition-workspace";

export const metadata: Metadata = { title: "Purchase request" };

export default async function PurchaseRequisitionDetailPage({
  params,
  searchParams,
}: PageProps<"/purchasing/requisitions/[purchaseRequisitionId]">) {
  await requireScreen("purchasing-pr-detail");
  const user = await requireUser();
  const purchaseRequisitionId = Number((await params).purchaseRequisitionId);

  if (
    !Number.isInteger(purchaseRequisitionId) ||
    purchaseRequisitionId <= 0
  ) {
    notFound();
  }

  const workspace = await getPurchaseRequisitionWorkspaceService(
    user,
    purchaseRequisitionId,
  );

  if (!workspace) {
    notFound();
  }

  const rawReviseQuoteId = (await searchParams).revise;
  const reviseQuoteId = Array.isArray(rawReviseQuoteId)
    ? rawReviseQuoteId[0]
    : rawReviseQuoteId;
  const parsedReviseQuoteId = reviseQuoteId ? Number(reviseQuoteId) : null;
  const quoteToRevise =
    parsedReviseQuoteId !== null &&
    Number.isInteger(parsedReviseQuoteId) &&
    parsedReviseQuoteId > 0
      ? (workspace.quotes.find(
          (quote) => quote.quoteId === parsedReviseQuoteId,
        ) ?? null)
      : null;

  return (
    <>
      <PageHeader
        back={{
          href: "/purchasing/requisitions",
          label: "Back to purchase requests",
        }}
        title={formatPrNumber(purchaseRequisitionId)}
        description="Compare supplier offers before preparing a purchase order. A quote is not a purchase; Accounting approves the PO separately."
      />
      <PurchaseRequisitionWorkspace
        workspace={workspace}
        quoteToRevise={quoteToRevise}
      />
    </>
  );
}
