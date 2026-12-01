import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { requireScreen, requireUser } from "@/modules/core";
import { listSupplierEvaluationsService } from "@/modules/purchasing";
import { SupplierDirectory } from "@/modules/purchasing/components/supplier-directory";
import { SupplierForm } from "@/modules/purchasing/components/supplier-form";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  await requireScreen("purchasing-supplier-list");
  const user = await requireUser();
  const suppliers = await listSupplierEvaluationsService(user);
  const canManage = user.role === "purchasing_staff";

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Maintain supplier records and evaluate delivery acceptance, order commitments, and discrepancy history."
      />
      <SupplierDirectory suppliers={suppliers} canManage={canManage} />
      {canManage && <SupplierForm />}
    </>
  );
}
