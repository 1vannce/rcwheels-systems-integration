import type { AppRole, FormStatusTone } from "@/modules/core";

import type { RequisitionStatus } from "../types/requisition.dto";

/**
 * Human labels for the database status values, shared by the status badge and
 * the form register so both name a status the same way.
 */
export const requisitionStatusLabels: Record<RequisitionStatus, string> = {
  pending_approval: "Pending Approval",
  rejected: "Rejected",
  approved: "Approved",
  awaiting_stock: "Awaiting Stock",
  for_delivery: "For Delivery",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  pending_resolution: "Pending Resolution",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

/** Register tone per status (the badge has its own richer tone map). */
export const requisitionFormStatusTones: Record<RequisitionStatus, FormStatusTone> = {
  pending_approval: "waiting",
  rejected: "closed",
  approved: "active",
  awaiting_stock: "waiting",
  for_delivery: "active",
  out_for_delivery: "active",
  delivered: "waiting",
  pending_resolution: "review",
  fulfilled: "done",
  cancelled: "closed",
};

/** Who the register's "waiting" scope should show for each status. */
export const requisitionWaitingRoles: Record<RequisitionStatus, readonly AppRole[]> = {
  pending_approval: ["requisition_approver"],
  rejected: ["requester"],
  approved: ["inventory_custodian"],
  awaiting_stock: ["inventory_custodian"],
  for_delivery: ["inventory_manager"],
  out_for_delivery: ["requester", "delivery_operations"],
  delivered: ["requisition_approver"],
  pending_resolution: ["requisition_approver"],
  fulfilled: [],
  cancelled: [],
};
