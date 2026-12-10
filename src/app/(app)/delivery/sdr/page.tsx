import type { Metadata } from "next";
import { redirect } from "next/navigation";

import PageHeader from "@/components/page-header";
import { canUploadAttachment, listAttachments, requireScreen } from "@/modules/core";
import { listSupplierDiscrepancies } from "@/modules/delivery";
import {
  CreateSupplierDiscrepancyForm,
  type DiscrepancyOrderOption,
} from "@/modules/delivery/components/supplier-discrepancy-forms";
import { SupplierDiscrepancyList } from "@/modules/delivery/components/supplier-discrepancy-list";
import {
  formatPoNumber,
  listPurchaseOrdersForDiscrepancyService,
} from "@/modules/purchasing";

export const metadata: Metadata = { title: "Supplier discrepancies" };

export default async function SupplierDiscrepancyReportsPage() {
  const user = await requireScreen("delivery-sdr");
  const canEdit = user.role === "inventory_custodian";
  const canAgree = user.role === "purchasing_staff";

  // The administrator can inspect reports but cannot run this lifecycle.
  if (!canEdit && !canAgree && user.role !== "system_administrator") {
    redirect("/forbidden");
  }

  const reports = await listSupplierDiscrepancies(user);
  const canResolve = canEdit || canAgree;
  const canUpload = canUploadAttachment(user.role, "supplier_discrepancy");
  const attachmentEntries = await Promise.all(
    reports.map(async (report) => [
      report.supplierDiscrepancyId,
      await listAttachments({
        kind: "supplier_discrepancy",
        id: report.supplierDiscrepancyId,
      }),
    ] as const),
  );
  const attachmentsBySdrId = Object.fromEntries(attachmentEntries);

  const orders: DiscrepancyOrderOption[] = canEdit
    ? (await listPurchaseOrdersForDiscrepancyService(user)).map((order) => ({
        purchaseOrderId: order.purchaseOrderId,
        label: formatPoNumber(order.purchaseOrderId),
        supplierName: order.supplierName,
        lines: order.lines.map((line) => ({
          purchaseOrderLineId: line.purchaseOrderLineId,
          itemCode: line.itemCode,
          itemName: line.itemName,
          unit: line.unit,
          outstandingQty: line.outstandingQty,
        })),
      }))
    : [];

  return (
    <>
      <PageHeader
        title="Supplier discrepancies"
        description={
          canAgree
            ? "Problems reported on supplier deliveries. Agree the supplier action, then resolve the report once it is met."
            : "Problems reported on supplier deliveries and the action agreed with the supplier."
        }
      />
      {canEdit && <CreateSupplierDiscrepancyForm orders={orders} />}
      <SupplierDiscrepancyList
        reports={reports}
        canEdit={canEdit}
        canAgree={canAgree}
        canResolve={canResolve}
        attachmentsBySdrId={attachmentsBySdrId}
        canUploadAttachments={canUpload}
      />
    </>
  );
}
