import { DocumentAttachments } from "@/components/document-attachments";
import { ScrollToHash } from "@/components/scroll-to-hash";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import type { Attachment } from "@/modules/core";
import { formatPoNumber } from "@/modules/purchasing";

import type {
  SupplierCommitmentAction,
  SupplierDiscrepancy,
  SupplierDiscrepancyStatus,
} from "../types/supplier-discrepancy.type";
import { formatDate, formatDateTime } from "../utils/date.util";
import { compareQuantities, formatQuantity } from "../utils/quantity.util";
import {
  AgreeSupplierDiscrepancyForm,
  ResolveSupplierDiscrepancyForm,
  UpdateSupplierDiscrepancyForm,
} from "./supplier-discrepancy-forms";

const statusLabels: Record<SupplierDiscrepancyStatus, string> = {
  open: "Open",
  agreed: "Agreed",
  resolved: "Resolved",
};

const statusTones: Record<SupplierDiscrepancyStatus, StatusTone> = {
  open: "waiting",
  agreed: "review",
  resolved: "done",
};

const commitmentLabels: Record<SupplierCommitmentAction, string> = {
  replace: "Replace",
  credit: "Credit",
  cancel: "Cancel the balance",
};

const commitmentStatusLabels = {
  open: "awaiting",
  fulfilled: "fulfilled",
} as const;

/**
 * Supplier Discrepancy Reports (SDRs), newest first. A Custodian corrects an
 * open report, Purchasing agrees the supplier action, and either role resolves
 * it once the commitment is met (BR-SR-07, BR-SR-08).
 */
export function SupplierDiscrepancyList({
  reports,
  canEdit,
  canAgree,
  canResolve,
  attachmentsBySdrId = {},
  canUploadAttachments = false,
}: {
  reports: SupplierDiscrepancy[];
  canEdit: boolean;
  canAgree: boolean;
  canResolve: boolean;
  attachmentsBySdrId?: Record<number, Attachment[]>;
  canUploadAttachments?: boolean;
}) {
  if (reports.length === 0) {
    return (
      <EmptyState
        title="No supplier discrepancy reports"
        description="A rejected or short delivery opens a report here. The Custodian can also record one by hand."
      />
    );
  }

  return (
    <>
      <ScrollToHash />
      <ul className="flex flex-col gap-3">
        {reports.map((report) => {
          const open = report.status === "open";
          const agreed = report.status === "agreed";
          const awaitingAccountingCancel =
            report.commitment?.agreedAction === "cancel" &&
            compareQuantities(report.outstandingQty, "0") > 0;

          return (
            <li
              key={report.supplierDiscrepancyId}
              id={`sdr-${report.supplierDiscrepancyId}`}
              className="flex flex-col gap-3 rounded-lg border p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <p className="font-medium">
                    SDR {report.supplierDiscrepancyId} on {formatPoNumber(report.purchaseOrderId)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Reported by {report.reportedByName}, {formatDateTime(report.reportedAt)}
                  </p>
                </div>
                <StatusBadge tone={statusTones[report.status]}>
                  {statusLabels[report.status]}
                </StatusBadge>
              </div>

              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">Supplier</dt>
                  <dd>{report.supplierName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Item</dt>
                  <dd>
                    {report.itemCode} {report.itemName}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Affected quantity</dt>
                  <dd className="tabular-nums">
                    {formatQuantity(report.affectedQty)} {report.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Outstanding on PO line</dt>
                  <dd className="tabular-nums">
                    {formatQuantity(report.outstandingQty)} {report.unit}
                  </dd>
                </div>
                <div className="sm:col-span-3">
                  <dt className="text-muted-foreground">Problem</dt>
                  <dd>{report.problem}</dd>
                </div>
                {report.commitment && (
                  <div className="sm:col-span-3">
                    <dt className="text-muted-foreground">Supplier commitment</dt>
                    <dd>
                      {commitmentLabels[report.commitment.agreedAction]} ·{" "}
                      <span className="tabular-nums">
                        {formatQuantity(report.commitment.committedQty)} {report.unit}
                      </span>{" "}
                      · expected {formatDate(report.commitment.expectedDeliveryDate)} ·{" "}
                      {commitmentStatusLabels[report.commitment.status]}
                    </dd>
                  </div>
                )}
                {report.resolutionAction && (
                  <div className="sm:col-span-3">
                    <dt className="text-muted-foreground">Resolution note</dt>
                    <dd>{report.resolutionAction}</dd>
                  </div>
                )}
              </dl>

              {open && canEdit && <UpdateSupplierDiscrepancyForm report={report} />}
              {open && canAgree && <AgreeSupplierDiscrepancyForm report={report} />}
              {agreed && canResolve && (
                <>
                  {awaitingAccountingCancel && (
                    <p className="rounded-md border border-dashed bg-muted/40 p-3 text-sm text-muted-foreground">
                      Awaiting Accounting cancellation of the purchase order balance. The report can
                      be resolved once nothing is left on the line.
                    </p>
                  )}
                  <ResolveSupplierDiscrepancyForm report={report} />
                </>
              )}

              <DocumentAttachments
                attachments={attachmentsBySdrId[report.supplierDiscrepancyId] ?? []}
                targetKind="supplier_discrepancy"
                targetId={report.supplierDiscrepancyId}
                returnPath="/delivery/sdr"
                canUpload={canUploadAttachments}
                documentTypeOptions={[
                  "Damage photo",
                  "Delivery receipt",
                  "Supplier invoice",
                  "Supporting document",
                ]}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
