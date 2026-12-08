import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";

import type { RequisitionStatus } from "../types/requisition.dto";
import { requisitionStatusLabels } from "../utils/requisition-status.util";

/**
 * Tone per status. Waiting states need someone to act, active states are
 * moving through the stockroom, and stopped states closed without delivery.
 */
const statusTones: Record<RequisitionStatus, StatusTone> = {
  pending_approval: "waiting",
  awaiting_stock: "waiting",
  pending_resolution: "review",
  approved: "active",
  for_delivery: "active",
  out_for_delivery: "active",
  // Everything accepted or cancelled; the approver still marks it Fulfilled.
  delivered: "waiting",
  fulfilled: "done",
  rejected: "stopped",
  cancelled: "closed",
};

/** A tag showing one requisition status in words and colour. */
export function RequisitionStatusBadge({ status }: { status: RequisitionStatus }) {
  return <StatusBadge tone={statusTones[status]}>{requisitionStatusLabels[status]}</StatusBadge>;
}
