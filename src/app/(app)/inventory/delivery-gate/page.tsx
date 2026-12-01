import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { requireScreen } from "@/modules/core";
import { listWaitingForDeliveryGateService as listWaitingForDeliveryGate } from "@/modules/requisition";
import { DispatchQueue } from "@/modules/requisition/components/dispatch-queue";

export const metadata: Metadata = { title: "Delivery gate" };

export default async function DeliveryGatePage() {
  await requireScreen("inventory-delivery-gate");
  const requisitions = await listWaitingForDeliveryGate();

  return (
    <>
      <PageHeader
        title="Delivery gate"
        description="Requests with an acknowledgement receipt prepared by the Custodian. Set them For Delivery before items can leave the stockroom."
      />
      <DispatchQueue
        requisitions={requisitions}
        itemsHeading="Prepared items"
        emptyMessage="No prepared acknowledgement receipts are waiting for your For Delivery approval."
        actionLabel="Review for delivery"
        detailFrom="delivery-gate"
      />
    </>
  );
}
