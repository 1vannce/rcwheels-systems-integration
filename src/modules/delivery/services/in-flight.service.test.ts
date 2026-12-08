import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";

import { db } from "@/db";
import {
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  requisitions,
  roles,
  suppliers,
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

import { listInFlightRowsService } from "./in-flight.service";

describeWithDatabase("in-flight stage matrix", () => {
  let people: Record<AppRole, AppUser>;

  beforeEach(async () => {
    await resetDatabase();
    people = await createUsersForEveryRole();
  });

  afterAll(closeDatabase);

  async function requestFor(
    actor: AppUser,
    code: string,
    status: (typeof requisitions.$inferInsert)["status"] = "pending_approval",
  ) {
    const itemId = await createItem(code, "10");
    const request = await createRequisitionLine(actor.userId, itemId, "2");

    await db
      .update(requisitions)
      .set({ status })
      .where(eq(requisitions.requisitionId, request.requisitionId));

    return { ...request, itemId };
  }

  async function addPurchaseRequest(
    request: { requisitionLineId: number; itemId: number },
    status: "open" | "covered" = "open",
  ) {
    const [header] = await db
      .insert(purchaseRequisitions)
      .values({
        requestedBy: people.inventory_custodian.userId,
        requestReason: "shortage",
        status,
      })
      .returning();
    const [line] = await db
      .insert(purchaseRequisitionLines)
      .values({
        purchaseRequisitionId: header.purchaseRequisitionId,
        requisitionLineId: request.requisitionLineId,
        itemId: request.itemId,
        requestedQty: "2",
      })
      .returning();

    return { header, line };
  }

  async function addPlacedOrder(
    line: { purchaseRequisitionLineId: number; itemId: number },
  ) {
    const [supplier] = await db
      .insert(suppliers)
      .values({ supplierName: "In-flight Supplier" })
      .returning();
    const [order] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.supplierId,
        preparedBy: people.purchasing_staff.userId,
        status: "placed",
        orderedAt: new Date(),
      })
      .returning();
    await db.insert(purchaseOrderLines).values({
      purchaseOrderId: order.purchaseOrderId,
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      orderedQty: "2",
      unitPrice: "10.00",
    });

    return order;
  }

  async function secondRequester(): Promise<AppUser> {
    const [requesterRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.roleName, "requester"));
    const [user] = await db
      .insert(usersTable)
      .values({
        authUserId: crypto.randomUUID(),
        email: "inflight-other@rcwheels.test",
        fullName: "Other Requester",
        roleId: requesterRole.roleId,
      })
      .returning();

    return {
      userId: user.userId,
      email: user.email,
      fullName: user.fullName,
      role: "requester",
      approverId: user.approverId,
    };
  }

  it("derives each stage from the request and its purchase chain", async () => {
    const approval = await requestFor(people.requester, "INFLIGHT-A");
    const stock = await requestFor(people.requester, "INFLIGHT-B", "approved");
    const purchasing = await requestFor(people.requester, "INFLIGHT-C", "approved");
    const purchasingPr = await addPurchaseRequest(purchasing);
    const receiving = await requestFor(people.requester, "INFLIGHT-D", "approved");
    const receivingPr = await addPurchaseRequest(receiving);
    await addPlacedOrder(receivingPr.line);
    const delivery = await requestFor(people.requester, "INFLIGHT-E", "for_delivery");
    const resolution = await requestFor(
      people.requester,
      "INFLIGHT-F",
      "pending_resolution",
    );
    const done = await requestFor(people.requester, "INFLIGHT-G", "fulfilled");

    const rows = await listInFlightRowsService(people.requester);
    const byId = new Map(rows.map((row) => [row.requisitionId, row]));

    expect(byId.get(approval.requisitionId)?.stage).toBe("approval");
    expect(byId.get(approval.requisitionId)?.currentOwnerRole).toBe(
      "requisition_approver",
    );

    expect(byId.get(stock.requisitionId)?.stage).toBe("stock");
    expect(byId.get(stock.requisitionId)?.currentOwnerRole).toBe(
      "inventory_custodian",
    );

    expect(byId.get(purchasing.requisitionId)?.stage).toBe("purchasing");
    expect(byId.get(purchasing.requisitionId)?.purchaseRequisition?.id).toBe(
      purchasingPr.header.purchaseRequisitionId,
    );
    expect(byId.get(purchasing.requisitionId)?.currentOwnerRole).toBe(
      "purchasing_staff",
    );

    expect(byId.get(receiving.requisitionId)?.stage).toBe("receiving");
    expect(byId.get(receiving.requisitionId)?.purchaseOrder?.statusLabel).toBe(
      "Placed",
    );
    expect(byId.get(receiving.requisitionId)?.currentOwnerRole).toBe(
      "inventory_custodian",
    );

    expect(byId.get(delivery.requisitionId)?.stage).toBe("delivery");
    expect(byId.get(delivery.requisitionId)?.currentOwnerRole).toBe(
      "inventory_manager",
    );

    expect(byId.get(resolution.requisitionId)?.stage).toBe("resolution");
    expect(byId.get(resolution.requisitionId)?.currentOwnerRole).toBe(
      "requisition_approver",
    );

    expect(byId.get(done.requisitionId)?.stage).toBe("done");
    expect(byId.get(done.requisitionId)?.daysInStage).toBeGreaterThanOrEqual(0);
  });

  it("filters rows by the viewer's request access", async () => {
    const own = await requestFor(people.requester, "INFLIGHT-H");
    const other = await secondRequester();
    const otherRequest = await requestFor(other, "INFLIGHT-I");

    const ownRows = await listInFlightRowsService(people.requester);
    expect(ownRows.map((row) => row.requisitionId)).toContain(own.requisitionId);
    expect(ownRows.map((row) => row.requisitionId)).not.toContain(
      otherRequest.requisitionId,
    );

    expect(await listInFlightRowsService(other)).toHaveLength(1);

    const custodianRows = await listInFlightRowsService(people.inventory_custodian);
    expect(custodianRows).toHaveLength(2);
  });

  it("opens linked requests at the print sheet, not the request page", async () => {
    const request = await requestFor(people.requester, "INFLIGHT-LINK");
    await addPurchaseRequest(request);

    const purchasingRows = await listInFlightRowsService(people.purchasing_staff);
    expect(
      purchasingRows.find((row) => row.requisitionId === request.requisitionId)
        ?.href,
    ).toBe(`/requisitions/${request.requisitionId}/print`);

    const accountingRows = await listInFlightRowsService(
      people.accounting_associate,
    );
    expect(
      accountingRows.find((row) => row.requisitionId === request.requisitionId)
        ?.href,
    ).toBe(`/requisitions/${request.requisitionId}/print`);

    const requesterRows = await listInFlightRowsService(people.requester);
    expect(
      requesterRows.find((row) => row.requisitionId === request.requisitionId)
        ?.href,
    ).toBe(`/requisitions/${request.requisitionId}`);
  });
});
