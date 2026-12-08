import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  acknowledgementReceipts,
  dispatches,
  dispatchLines,
  roles,
  users as usersTable,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createRequisitionLine } from "@/test/stock-fixtures";

import type {
  AcknowledgementReceiptFormHeader,
  RequisitionFormHeader,
} from "../repositories/requisition.form-row.repository";
import {
  canViewRequisitionsService,
  getAcknowledgementReceiptPrintService,
  getAcknowledgementReceiptRequisitionIdService,
  getRequisitionPrintService,
  listAcknowledgementReceiptFormRowsService,
  listRequisitionChainRowsService,
  listRequisitionFormRowsService,
  toAcknowledgementReceiptFormRow,
  toRequisitionFormRow,
} from "./requisition.form-rows.service";

it("maps an RF header to a register row", () => {
  const header: RequisitionFormHeader = {
    requisitionId: 42,
    submittedBy: 7,
    requestedForUserId: null,
    submittedByName: "Test Requester",
    approverId: 8,
    requesterName: "Test Requester",
    submittedAt: new Date("2026-12-01T02:00:00Z"),
    isUrgent: false,
    purpose: "Brake pads",
    deliveryDate: "2026-12-05",
    deliveryLocation: "Workshop",
    status: "pending_approval",
    lineCount: 2,
  };

  const row = toRequisitionFormRow(header);

  expect(row.key).toBe("requisition:42");
  expect(row.reference).toMatch(/^RF-/);
  expect(row.title).toBe("Brake pads");
  expect(row.statusLabel).toBe("Pending Approval");
  expect(row.statusTone).toBe("waiting");
  expect(row.waitingForRoles).toEqual(["requisition_approver"]);
  expect(row.anchorRequisitionId).toBe(42);
  expect(row.participantUserIds).toEqual([7]);
});

it("maps an acknowledgement receipt to a register row", () => {
  const header: AcknowledgementReceiptFormHeader = {
    acknowledgementReceiptId: 9,
    requisitionId: 42,
    requisitionSubmittedAt: new Date("2026-12-01T02:00:00Z"),
    preparedBy: 3,
    preparedByName: "Test Custodian",
    preparedAt: new Date("2026-12-02T02:00:00Z"),
    signedAt: null,
    dispatchStatus: "dispatched",
    submittedBy: 7,
    requestedForUserId: null,
    lineCount: 1,
  };

  const row = toAcknowledgementReceiptFormRow(header);

  expect(row.key).toBe("acknowledgement_receipt:9");
  expect(row.reference).toBe("AR-0009");
  expect(row.module).toBe("Delivery");
  expect(row.statusLabel).toBe("Prepared");
  expect(row.waitingForRoles).toEqual(["requester"]);
  expect(row.anchorRequisitionId).toBe(42);
});

describeWithDatabase("requisition form rows", () => {
  let users: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    users = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function requestFor(actor: AppUser, code: string) {
    const itemId = await createItem(code, "10");

    return createRequisitionLine(actor.userId, itemId, "2");
  }

  async function secondRequester() {
    const [requesterRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.roleName, "requester"));
    const [user] = await db
      .insert(usersTable)
      .values({
        authUserId: crypto.randomUUID(),
        email: "other-requester@rcwheels.test",
        fullName: "Other Requester",
        roleId: requesterRole.roleId,
      })
      .returning();

    return {
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role: "requester" as const,
      approverId: user.approverId,
    };
  }

  async function acknowledgementReceiptFor(request: {
    requisitionId: number;
    requisitionLineId: number;
  }) {
    const [dispatch] = await db
      .insert(dispatches)
      .values({
        requisitionId: request.requisitionId,
        dispatchedBy: users.inventory_custodian.userId,
        deliveryPersonnel: "Test Driver",
      })
      .returning();
    await db.insert(dispatchLines).values({
      dispatchId: dispatch.dispatchId,
      requisitionLineId: request.requisitionLineId,
      sentQty: "1",
    });
    const [receipt] = await db
      .insert(acknowledgementReceipts)
      .values({
        dispatchId: dispatch.dispatchId,
        preparedBy: users.inventory_custodian.userId,
      })
      .returning();

    return receipt;
  }

  it("filters RF rows by record access and the linked-purchase set", async () => {
    const own = await requestFor(users.requester, "REQ-ROW-A");
    const other = await requestFor(users.system_administrator, "REQ-ROW-B");

    const requesterRows = await listRequisitionFormRowsService(users.requester);
    expect(requesterRows.map((row) => row.anchorRequisitionId)).toEqual([
      own.requisitionId,
    ]);

    const custodianRows = await listRequisitionFormRowsService(
      users.inventory_custodian,
    );
    expect(custodianRows).toHaveLength(2);

    expect(await listRequisitionFormRowsService(users.purchasing_staff)).toEqual([]);

    const linkedRows = await listRequisitionFormRowsService(
      users.purchasing_staff,
      new Set([other.requisitionId]),
    );
    expect(linkedRows.map((row) => row.anchorRequisitionId)).toEqual([
      other.requisitionId,
    ]);
  });

  it("batch-checks record access", async () => {
    const own = await requestFor(users.requester, "REQ-ROW-C");
    const other = await requestFor(users.system_administrator, "REQ-ROW-D");

    const visible = await canViewRequisitionsService(users.requester, [
      own.requisitionId,
      other.requisitionId,
    ]);

    expect(visible.has(own.requisitionId)).toBe(true);
    expect(visible.has(other.requisitionId)).toBe(false);
  });

  it("returns the RF and its acknowledgement receipts for the chain", async () => {
    const request = await requestFor(users.requester, "REQ-ROW-E");
    const receipt = await acknowledgementReceiptFor(request);

    const chain = await listRequisitionChainRowsService(
      users.requester,
      request.requisitionId,
    );

    expect(chain.map((row) => row.formType)).toEqual([
      "requisition",
      "acknowledgement_receipt",
    ]);
    expect(chain[1].reference).toBe(
      `AR-${String(receipt.acknowledgementReceiptId).padStart(4, "0")}`,
    );

    const linked = await listAcknowledgementReceiptFormRowsService(
      users.purchasing_staff,
      new Set([request.requisitionId]),
    );
    expect(linked).toHaveLength(1);

    const hidden = await listAcknowledgementReceiptFormRowsService(
      users.purchasing_staff,
    );
    expect(hidden).toEqual([]);
  });

  it("serves print data only through a readable or linked anchor", async () => {
    const own = await requestFor(users.requester, "REQ-PRINT-A");
    const other = await secondRequester();

    expect(
      await getRequisitionPrintService(users.requester, own.requisitionId),
    ).not.toBeNull();
    expect(await getRequisitionPrintService(other, own.requisitionId)).toBeNull();
    expect(
      await getRequisitionPrintService(users.purchasing_staff, own.requisitionId),
    ).toBeNull();
    expect(
      await getRequisitionPrintService(
        users.purchasing_staff,
        own.requisitionId,
        true,
      ),
    ).not.toBeNull();

    const receipt = await acknowledgementReceiptFor(own);

    expect(
      await getAcknowledgementReceiptRequisitionIdService(
        receipt.acknowledgementReceiptId,
      ),
    ).toBe(own.requisitionId);
    expect(
      await getAcknowledgementReceiptPrintService(
        users.requester,
        receipt.acknowledgementReceiptId,
      ),
    ).not.toBeNull();
    expect(
      await getAcknowledgementReceiptPrintService(
        other,
        receipt.acknowledgementReceiptId,
      ),
    ).toBeNull();
    expect(
      await getAcknowledgementReceiptPrintService(
        users.purchasing_staff,
        receipt.acknowledgementReceiptId,
        true,
      ),
    ).not.toBeNull();
  });
});
