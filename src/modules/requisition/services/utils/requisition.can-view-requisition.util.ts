import "server-only";

import type { AppUser } from "@/modules/core";
import {
  DELIVERY_VISIBLE_STATUSES,
  type RequisitionDto,
  type RequisitionStatus,
} from "../../types/requisition.dto";

/**
 * Record-level access: the submitter, the mechanic recipient, the submitter's
 * assigned approver, requisition approvers with department oversight, inventory roles, and admin.
 *
 * Delivery or Operations personnel may also read a request, but only while it
 * is in a delivery state (BR-DL-03, BR-DL-08). They deliver, return, and
 * receive items on those requests; earlier and closed requests stay hidden.
 */
export function canViewRequisitionUtil(
  actor: AppUser,
  requisition: RequisitionDto,
): boolean {
  return (
    actor.userId === requisition.submittedBy ||
    actor.userId === requisition.requestedForUserId ||
    actor.userId === requisition.approverId ||
    actor.role === "requisition_approver" ||
    actor.role === "inventory_custodian" ||
    actor.role === "inventory_manager" ||
    actor.role === "system_administrator" ||
    (actor.role === "delivery_operations" &&
      (DELIVERY_VISIBLE_STATUSES as readonly RequisitionStatus[]).includes(
        requisition.status,
      ))
  );
}
