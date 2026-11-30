import { describe, expect, it } from "vitest";

import type { AppUser } from "@/modules/core/types/user.type";
import type { AppRole } from "@/modules/core/types/role.type";

import {
  DELIVERY_VISIBLE_STATUSES,
  requisitionStatuses,
  type RequisitionDto,
  type RequisitionStatus,
} from "../../types/requisition.dto";
import { canViewRequisitionUtil as canViewRequisition } from "./requisition.can-view-requisition.util";

function user(role: AppRole, userId = 100): AppUser {
  return {
    userId,
    email: `${role}@rcwheels.test`,
    fullName: "Test User",
    role,
    approverId: null,
  };
}

function requisition(status: RequisitionStatus): RequisitionDto {
  return {
    requisitionId: 40,
    submittedBy: 1,
    submittedByName: "Rina Cruz",
    requestedForUserId: null,
    approverId: 2,
    requesterName: "Rina Cruz",
    submittedAt: new Date("2026-11-01T08:00:00Z"),
    isUrgent: false,
    purpose: "Test request",
    deliveryDate: "2026-11-05",
    deliveryLocation: "Bay 2",
    status,
  };
}

const deliveryPerson = user("delivery_operations");

describe("canViewRequisitionUtil", () => {
  it("lets delivery personnel read a request in every delivery status", () => {
    for (const status of DELIVERY_VISIBLE_STATUSES) {
      expect(canViewRequisition(deliveryPerson, requisition(status))).toBe(true);
    }
  });

  it("keeps requests outside the delivery states hidden from delivery personnel", () => {
    const hidden = requisitionStatuses.filter(
      (status) => !(DELIVERY_VISIBLE_STATUSES as readonly RequisitionStatus[]).includes(status),
    );

    // Guards against an empty loop if the status list ever changes.
    expect(hidden.length).toBeGreaterThan(0);

    for (const status of hidden) {
      expect(canViewRequisition(deliveryPerson, requisition(status))).toBe(false);
    }
  });

  it("still refuses an unrelated requester in a delivery status", () => {
    expect(canViewRequisition(user("requester"), requisition("out_for_delivery"))).toBe(false);
  });

  it("keeps the existing record access unchanged", () => {
    const outForDelivery = requisition("out_for_delivery");

    expect(canViewRequisition(user("requester", 1), outForDelivery)).toBe(true);
    expect(
      canViewRequisition(user("requester", outForDelivery.approverId!), outForDelivery),
    ).toBe(true);
    expect(canViewRequisition(user("inventory_custodian"), outForDelivery)).toBe(true);
    expect(canViewRequisition(user("inventory_manager"), requisition("pending_approval"))).toBe(
      true,
    );
    expect(canViewRequisition(user("system_administrator"), requisition("fulfilled"))).toBe(true);
  });
});
