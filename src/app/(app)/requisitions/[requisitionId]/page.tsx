import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocumentAttachments } from "@/components/document-attachments";
import { RelatedFormsTable } from "@/components/related-forms-table";
import {
  canUploadAttachment,
  listAttachments,
  mergeFormRows,
  requireUser,
} from "@/modules/core";
import {
  compareQuantities,
  listItemsWithStock,
  subtractQuantities,
  todayInManila,
} from "@/modules/inventory";
import {
  getPurchaseRequestContextService,
  listPurchaseChainRowsService,
} from "@/modules/purchasing";
import { listDeliveryChainRowsService } from "@/modules/delivery";
import { PurchaseRequestPanel } from "@/modules/purchasing/components/purchase-request-panel";
import {
  getRequisitionDetailService as getRequisitionDetail,
  listActiveMechanicsService,
  listRequisitionChainRowsService,
} from "@/modules/requisition";
import { ApprovalDecision } from "@/modules/requisition/components/approval-decision";
import { CancelRequisitionForm } from "@/modules/requisition/components/cancel-requisition-form";
import { AR_PREPARABLE_STATUSES } from "@/modules/requisition/types/requisition.dto";
import { formatRfNumber } from "@/modules/requisition/utils/rf-number.util";
import { ArPreparationForm } from "@/modules/requisition/components/ar-preparation-form";
import { DispatchButton } from "@/modules/requisition/components/dispatch-button";
import { FulfilButton } from "@/modules/requisition/components/fulfil-button";
import { MarkAwaitingStockButton } from "@/modules/requisition/components/mark-awaiting-stock-button";
import { RequisitionDetails } from "@/modules/requisition/components/requisition-details";
import { RequisitionForm } from "@/modules/requisition/components/requisition-form";
import { ReserveForm } from "@/modules/requisition/components/reserve-form";
import { SetForDeliveryButton } from "@/modules/requisition/components/set-for-delivery-button";

const gateDateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

export const metadata: Metadata = { title: "Request" };

export default async function RequisitionDetailPage({
  params,
  searchParams,
}: PageProps<"/requisitions/[requisitionId]">) {
  // Any signed-in user may open the route; record access is decided by
  // getRequisitionDetail so the approver's queue can link into the same page.
  const user = await requireUser();
  const requisitionId = Number((await params).requisitionId);
  const query = (await searchParams) ?? {};
  const fromSource = Array.isArray(query.from) ? query.from[0] : query.from;

  if (!Number.isInteger(requisitionId) || requisitionId <= 0) {
    notFound();
  }

  const detail = await getRequisitionDetail(user, requisitionId);

  // Null also covers requests the user may not see, so the page does not
  // reveal that another person's request exists.
  if (!detail) {
    notFound();
  }

  const isApprover = detail.requisition.approverId === user.userId;
  const canDecide = isApprover && detail.requisition.status === "pending_approval";
  const isSubmitter = detail.requisition.submittedBy === user.userId;
  const canResubmit = isSubmitter && detail.requisition.status === "rejected";
  const canUploadAr = canUploadAttachment(user.role, "acknowledgement_receipt");
  const acknowledgementReceipts = detail.acknowledgementReceipts ?? [];
  const [items, mechanics, arAttachments] = await Promise.all([
    canResubmit ? listItemsWithStock() : Promise.resolve(null),
    canResubmit ? listActiveMechanicsService() : Promise.resolve(null),
    Promise.all(
      acknowledgementReceipts.map(async (ar) => ({
        ar,
        attachments: await listAttachments({
          kind: "acknowledgement_receipt",
          id: ar.acknowledgementReceiptId,
        }),
      })),
    ),
  ]);
  const [requisitionChain, purchaseChain, deliveryChain] = await Promise.all([
    listRequisitionChainRowsService(user, requisitionId),
    listPurchaseChainRowsService(user, requisitionId, detail !== null),
    listDeliveryChainRowsService(user, requisitionId),
  ]);
  const relatedRows = mergeFormRows(requisitionChain, purchaseChain, deliveryChain);

  const isCustodian = user.role === "inventory_custodian";
  const canReserve =
    isCustodian &&
    (detail.requisition.status === "approved" || detail.requisition.status === "awaiting_stock");

  const backHref =
    fromSource === "notifications"
      ? "/notifications"
      : fromSource === "delivery-gate"
        ? "/inventory/delivery-gate"
        : user.role === "delivery_operations"
          ? "/delivery/internal"
          : isApprover
            ? "/requisitions/approvals"
            : isCustodian
              ? detail.requisition.status === "for_delivery"
                ? "/inventory/dispatch"
                : "/inventory/issue-queue"
              : user.role === "inventory_manager" || user.role === "system_administrator"
                ? "/requisitions"
                : "/requisitions/my-requests";
  const backLabel =
    fromSource === "notifications"
      ? "Back to notifications"
      : fromSource === "delivery-gate"
        ? "Back to delivery gate"
        : user.role === "delivery_operations"
          ? "Back to internal delivery queue"
          : isApprover
            ? "Back to approval queue"
            : isCustodian
              ? detail.requisition.status === "for_delivery"
                ? "Back to dispatch"
                : "Back to issue queue"
              : user.role === "inventory_manager" || user.role === "system_administrator"
                ? "Back to all requisitions"
                : "Back to my requests";

  const reserveLines = detail.lines.map((line) => {
    const available =
      compareQuantities(line.availableStock, "0") < 0 ? "0" : line.availableStock;
    const maxQty =
      compareQuantities(line.reservableQty, available) > 0 ? available : line.reservableQty;

    return {
      requisitionLineId: line.requisitionLineId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      needQty: line.reservableQty,
      availableQty: available,
      maxQty,
    };
  });

  const nothingReservable = reserveLines.every(
    (line) => compareQuantities(line.maxQty, "0") <= 0,
  );
  const hasReservations = detail.lines.some(
    (line) => compareQuantities(line.reservedQty, "0") > 0,
  );
  const canMarkAwaitingStock =
    canReserve &&
    detail.requisition.status === "approved" &&
    nothingReservable &&
    !hasReservations;
  const purchaseContext =
    isCustodian && detail.requisition.status === "awaiting_stock"
      ? await getPurchaseRequestContextService(user, requisitionId)
      : null;

  const pendingGate = detail.pendingDeliveryGate ?? null;
  const canPrepareAr =
    isCustodian &&
    pendingGate === null &&
    (AR_PREPARABLE_STATUSES as readonly string[]).includes(detail.requisition.status) &&
    detail.lines.some((line) => compareQuantities(line.reservedQty, "0") > 0);

  const canSetForDelivery = user.role === "inventory_manager" && pendingGate !== null;
  const showPendingGateNotice =
    pendingGate !== null && !canSetForDelivery && (isCustodian || user.role === "system_administrator");
  const canDispatch = isCustodian && detail.requisition.status === "for_delivery";
  const canFulfil = isApprover && detail.requisition.status === "delivered";
  const hasInTransit = detail.lines.some((line) => {
    const inTransit = subtractQuantities(
      subtractQuantities(line.dispatchedQty, line.acceptedQty),
      line.returnedQty,
    );

    return compareQuantities(inTransit, "0") > 0;
  });
  const approverCanCancel =
    isApprover &&
    pendingGate === null &&
    !hasInTransit &&
    (["pending_approval", "rejected", "approved", "awaiting_stock", "out_for_delivery"] as const).includes(
      detail.requisition.status as
        | "pending_approval"
        | "rejected"
        | "approved"
        | "awaiting_stock"
        | "out_for_delivery",
    );
  const requesterCanCancel =
    isSubmitter &&
    user.role === "requester" &&
    (detail.requisition.status === "pending_approval" || detail.requisition.status === "rejected");
  const canCancel = approverCanCancel || requesterCanCancel;
  const hasAcceptedItems = detail.lines.some(
    (line) => compareQuantities(line.acceptedQty, "0") > 0,
  );

  const arLines = detail.lines.map((line) => ({
    requisitionLineId: line.requisitionLineId,
    itemCode: line.itemCode,
    itemName: line.itemName,
    unit: line.unit,
    requestedQty: line.requestedQty,
    unissuedQty: line.unissuedQty,
    reservedQty: line.reservedQty,
    maxQty:
      compareQuantities(line.reservedQty, line.unissuedQty) > 0
        ? line.unissuedQty
        : line.reservedQty,
  }));

  const rfNumber = formatRfNumber(detail.requisition.requisitionId, detail.requisition.submittedAt);

  return (
    <>
      <RequisitionDetails detail={detail} backHref={backHref} backLabel={backLabel} />
      {canDecide && (
        <ApprovalDecision
          requisitionId={detail.requisition.requisitionId}
          lines={detail.lines.map((line) => ({
            requisitionLineId: line.requisitionLineId,
            itemCode: line.itemCode,
            itemName: line.itemName,
            unit: line.unit,
            requestedQty: line.requestedQty,
          }))}
        />
      )}
      {canMarkAwaitingStock ? (
        <MarkAwaitingStockButton requisitionId={detail.requisition.requisitionId} />
      ) : (
        canReserve &&
        !nothingReservable && (
          <ReserveForm requisitionId={detail.requisition.requisitionId} lines={reserveLines} />
        )
      )}
      {purchaseContext && (
        <PurchaseRequestPanel
          requisitionId={detail.requisition.requisitionId}
          context={purchaseContext}
        />
      )}
      {canPrepareAr && (
        <ArPreparationForm requisitionId={detail.requisition.requisitionId} lines={arLines} />
      )}
      {canSetForDelivery && pendingGate && (
        <SetForDeliveryButton
          requisitionId={detail.requisition.requisitionId}
          gate={pendingGate}
        />
      )}
      {showPendingGateNotice && pendingGate && (
        <section className="flex flex-col gap-2 rounded-lg border bg-card p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Awaiting delivery gate</h2>
          <p className="text-sm text-muted-foreground">
            Acknowledgement receipt prepared by{" "}
            <span className="font-medium text-foreground">{pendingGate.preparedByName}</span> on{" "}
            {gateDateFormat.format(pendingGate.preparedAt)} for delivery personnel{" "}
            <span className="font-medium text-foreground">{pendingGate.deliveryPersonnel}</span>.
            Waiting for the Inventory Control Manager to set this request For Delivery before items
            can be dispatched.
          </p>
        </section>
      )}
      {canDispatch && (
        <DispatchButton requisitionId={detail.requisition.requisitionId} />
      )}
      {canFulfil && <FulfilButton requisitionId={detail.requisition.requisitionId} />}
      {canCancel && (
        <CancelRequisitionForm
          requisitionId={detail.requisition.requisitionId}
          hasAcceptedItems={hasAcceptedItems}
        />
      )}
      {canResubmit && items && (
        <RequisitionForm
          autoRfNumber={rfNumber}
          currentUser={user}
          mode="resubmit"
          minimumDeliveryDate={todayInManila()}
          requisitionId={detail.requisition.requisitionId}
          submitLabel="Resubmit for approval"
          mechanics={mechanics ?? []}
          items={items.map(
            ({ itemId, itemCode, itemName, category, specification, unit, available }) => ({
              itemId,
              itemCode,
              itemName,
              category,
              specification,
              unit,
              available,
            }),
          )}
          initial={{
            requestedForUserId: detail.requisition.requestedForUserId,
            purpose: detail.requisition.purpose,
            deliveryDate: detail.requisition.deliveryDate,
            deliveryLocation: detail.requisition.deliveryLocation,
            isUrgent: detail.requisition.isUrgent,
            lines: detail.lines.map((line) => ({
              itemId: line.itemId,
              requestedQty: line.requestedQty,
            })),
          }}
        />
      )}
      {arAttachments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Acknowledgement receipts</h2>
          <div className="space-y-4">
            {arAttachments.map(({ ar, attachments }) => (
              <div
                key={ar.acknowledgementReceiptId}
                className="space-y-3 rounded-lg border bg-card p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      AR #{ar.acknowledgementReceiptId} · {ar.deliveryPersonnel}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Prepared by {ar.preparedByName} on {gateDateFormat.format(ar.preparedAt)} ·{" "}
                      {ar.dispatchStatus}
                    </p>
                  </div>
                </div>
                <DocumentAttachments
                  attachments={attachments}
                  targetKind="acknowledgement_receipt"
                  targetId={ar.acknowledgementReceiptId}
                  returnPath={`/requisitions/${detail.requisition.requisitionId}`}
                  canUpload={canUploadAr}
                  documentTypeOptions={[
                    "Acknowledgement receipt",
                    "Signed AR",
                    "Supporting document",
                  ]}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Related forms</h2>
        <RelatedFormsTable rows={relatedRows} />
      </section>
    </>
  );
}
