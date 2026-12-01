import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  auditLog,
  notifications,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  requisitions,
  stockBalances,
  stockMovements,
  suppliers,
} from "@/db/schema";
import type { AppRole, AppUser } from "@/modules/core";
import {
  closeDatabase,
  createUsersForEveryRole,
  describeWithDatabase,
  resetDatabase,
} from "@/test/db";
import { createItem, createRequisitionLine } from "@/test/stock-fixtures";

import { discardPurchaseOrderDraftService } from "./purchase-order.discard.service";
import { cancelPurchaseRequisitionService } from "./purchase-requisition.cancel.service";
import { listOpenPurchaseRequisitionsService } from "./purchase-requisition.lists.service";

type LinkedPoStatus =
  | "pending_approval"
  | "for_revision"
  | "approved"
  | "placed"
  | "partially_received"
  | "closed"
  | "cancelled";

describeWithDatabase("purchase requisition cancellation service", () => {
  let people: Record<AppRole, AppUser>;
  let sequence = 0;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
    sequence = 0;
  });

  afterAll(closeDatabase);

  async function setupPr(
    options: {
      status?: "open" | "covered" | "cancelled";
      requestedQty?: string;
    } = {},
  ) {
    sequence += 1;
    const itemId = await createItem(`PR-CANCEL-${sequence}`, "0");
    const request = await createRequisitionLine(
      people.requester.userId,
      itemId,
      options.requestedQty ?? "10",
    );
    await db
      .update(requisitions)
      .set({ status: "awaiting_stock" })
      .where(eq(requisitions.requisitionId, request.requisitionId));
    const [pr] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
        status: options.status ?? "open",
      })
      .returning();
    const [prLine] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: pr.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId,
        requestedQty: options.requestedQty ?? "10",
      })
      .returning();

    return {
      purchaseRequisitionId: pr.purchaseRequisitionId,
      purchaseRequisitionLineId: prLine.purchaseRequisitionLineId,
      requisitionId: request.requisitionId,
    };
  }

  async function createLinkedPo(
    purchaseRequisitionLineId: number,
    status: LinkedPoStatus = "pending_approval",
  ) {
    sequence += 1;
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: `PR Cancel Supplier ${sequence}` })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
        status,
      })
      .returning();
    const [line] = await db
      .insert(purchaseOrderLines)
      .values({
        purchaseOrderId: order.purchaseOrderId,
        purchaseRequisitionLineId,
        orderedQty: "10",
        unitPrice: "100",
      })
      .returning();

    return { purchaseOrderId: order.purchaseOrderId, purchaseOrderLineId: line.purchaseOrderLineId };
  }

  async function prStatus(purchaseRequisitionId: number) {
    const [row] = await db
      .select({ status: purchaseRequisitions.status })
      .from(purchaseRequisitions)
      .where(
        eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId),
      );

    return row.status;
  }

  it("cancels an open PR with no linked PO and notifies the Custodian", async () => {
    const source = await setupPr();

    const result = await cancelPurchaseRequisitionService(
      people.purchasing_staff,
      {
        purchaseRequisitionId: source.purchaseRequisitionId,
        reason: "The request is no longer needed.",
      },
    );

    expect(await prStatus(source.purchaseRequisitionId)).toBe("cancelled");
    expect(result.requisitionId).toBe(source.requisitionId);

    const audits = await db.select().from(auditLog);
    const audit = audits.find(
      (entry) =>
        entry.action === "purchase_requisition.cancel" &&
        entry.entityId === source.purchaseRequisitionId,
    );
    expect(audit).toBeDefined();
    expect(JSON.parse(audit?.changeDetails ?? "{}")).toMatchObject({
      previousStatus: "open",
      reason: "The request is no longer needed.",
      coverage: [
        expect.objectContaining({
          requestedQty: "10.000",
          committedQty: "0.000",
          remainingQty: "10.000",
        }),
      ],
    });

    const alerts = await db.select().from(notifications);
    expect(alerts).toContainEqual(
      expect.objectContaining({
        recipientUserId: people.inventory_custodian.userId,
        notificationType: "purchase_requisition_cancelled",
        requisitionId: source.requisitionId,
      }),
    );
  });

  it.each(["covered", "cancelled"] as const)(
    "blocks a %s purchase request",
    async (status) => {
      const source = await setupPr({ status });

      await expect(
        cancelPurchaseRequisitionService(people.purchasing_staff, {
          purchaseRequisitionId: source.purchaseRequisitionId,
          reason: "Close dead demand.",
        }),
      ).rejects.toThrow(
        status === "covered" ? "already covered" : "already cancelled",
      );

      expect(await prStatus(source.purchaseRequisitionId)).toBe(status);
    },
  );

  it("blocks a non-Purchasing role and audits the refusal", async () => {
    const source = await setupPr();

    await expect(
      cancelPurchaseRequisitionService(people.accounting_associate, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        reason: "Close dead demand.",
      }),
    ).rejects.toThrow("Only Purchasing Staff");

    expect(await prStatus(source.purchaseRequisitionId)).toBe("open");
    const audits = await db.select().from(auditLog);
    expect(audits).toContainEqual(
      expect.objectContaining({
        action: "blocked:purchase_requisition.cancel",
        entityId: source.purchaseRequisitionId,
      }),
    );
  });

  it("blocks a reason shorter than three characters", async () => {
    const source = await setupPr();

    await expect(
      cancelPurchaseRequisitionService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        reason: "no",
      }),
    ).rejects.toThrow("Give a reason");

    expect(await prStatus(source.purchaseRequisitionId)).toBe("open");
  });

  it("blocks a draft PO, then allows cancellation after the draft is discarded", async () => {
    const source = await setupPr();
    const linked = await createLinkedPo(
      source.purchaseRequisitionLineId,
      "pending_approval",
    );

    const blockedQueue = await listOpenPurchaseRequisitionsService();
    expect(
      blockedQueue.find(
        (request) =>
          request.purchaseRequisitionId === source.purchaseRequisitionId,
      ),
    ).toMatchObject({
      canCancel: false,
      cancelBlockedReason: expect.stringContaining(
        `Purchase order #${linked.purchaseOrderId}`,
      ),
    });

    await expect(
      cancelPurchaseRequisitionService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        reason: "Close dead demand.",
      }),
    ).rejects.toThrow(`Purchase order #${linked.purchaseOrderId} is Pending Approval`);

    await discardPurchaseOrderDraftService(people.purchasing_staff, {
      purchaseOrderId: linked.purchaseOrderId,
    });

    const unblockedQueue = await listOpenPurchaseRequisitionsService();
    expect(
      unblockedQueue.find(
        (request) =>
          request.purchaseRequisitionId === source.purchaseRequisitionId,
      ),
    ).toMatchObject({ canCancel: true, cancelBlockedReason: null });

    await cancelPurchaseRequisitionService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      reason: "Close dead demand.",
    });

    expect(await prStatus(source.purchaseRequisitionId)).toBe("cancelled");
  });

  it.each([
    "for_revision",
    "approved",
    "placed",
    "partially_received",
  ] as const)("blocks a %s linked PO", async (status) => {
    const source = await setupPr();
    const linked = await createLinkedPo(source.purchaseRequisitionLineId, status);

    await expect(
      cancelPurchaseRequisitionService(people.purchasing_staff, {
        purchaseRequisitionId: source.purchaseRequisitionId,
        reason: "Close dead demand.",
      }),
    ).rejects.toThrow(`Purchase order #${linked.purchaseOrderId}`);

    expect(await prStatus(source.purchaseRequisitionId)).toBe("open");
  });

  it("allows cancellation when linked POs are only closed or cancelled", async () => {
    const source = await setupPr();
    await createLinkedPo(source.purchaseRequisitionLineId, "closed");
    await createLinkedPo(source.purchaseRequisitionLineId, "cancelled");

    await cancelPurchaseRequisitionService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      reason: "The remaining demand is dead.",
    });

    expect(await prStatus(source.purchaseRequisitionId)).toBe("cancelled");
  });

  it("changes no requisition, PO, or stock record", async () => {
    const source = await setupPr();
    const linked = await createLinkedPo(source.purchaseRequisitionLineId, "closed");
    const balancesBefore = await db
      .select()
      .from(stockBalances)
      .orderBy(stockBalances.stockBalanceId);
    const [requisitionBefore] = await db
      .select()
      .from(requisitions)
      .where(eq(requisitions.requisitionId, source.requisitionId));

    await cancelPurchaseRequisitionService(people.purchasing_staff, {
      purchaseRequisitionId: source.purchaseRequisitionId,
      reason: "The remaining demand is dead.",
    });

    const [requisitionAfter] = await db
      .select()
      .from(requisitions)
      .where(eq(requisitions.requisitionId, source.requisitionId));
    const [orderAfter] = await db
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.purchaseOrderId, linked.purchaseOrderId));
    const balancesAfter = await db
      .select()
      .from(stockBalances)
      .orderBy(stockBalances.stockBalanceId);

    expect(requisitionAfter).toEqual(requisitionBefore);
    expect(orderAfter.status).toBe("closed");
    expect(balancesAfter).toEqual(balancesBefore);
    expect(await db.select().from(stockMovements)).toHaveLength(0);
  });
});
