import "server-only";

import { and, asc, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  auditLog,
  items,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequisitionLines,
  purchaseRequisitions,
  requisitionLines,
  users,
  supplierReceiptLines,
} from "@/db/schema";

import type {
  PurchaseOrderSourceLineDto,
  PurchaseOrderStatus,
  PurchaseRequisitionCoverageLineDto,
  PurchaseRequisitionDto,
  PurchaseRequisitionReason,
  PurchaseRequisitionStatus,
} from "../types/purchasing.dto";

/** PO states that count as committed demand against a PR line. */
const COMMITTED_PURCHASE_ORDER_STATUSES = [
  "approved",
  "placed",
  "partially_received",
  "closed",
] as const satisfies readonly PurchaseOrderStatus[];

/** PO states that reserve quantity but do not yet cover the PR line. */
const DRAFT_PURCHASE_ORDER_STATUSES = [
  "pending_approval",
  "for_revision",
] as const satisfies readonly PurchaseOrderStatus[];

/** A PR cannot be cancelled while a linked PO still needs a decision. */
const CANCELLATION_BLOCKING_STATUSES = [
  "pending_approval",
  "for_revision",
  "approved",
  "placed",
  "partially_received",
] as const satisfies readonly PurchaseOrderStatus[];

/**
 * PO states whose ordered quantity counts against a PR line's remaining
 * orderable quantity. Closed POs count their accepted part, so a shortfall
 * created by a cancelled balance is not ordered twice.
 */
const ORDERED_PURCHASE_ORDER_STATUSES = [
  "pending_approval",
  "for_revision",
  "approved",
  "placed",
  "partially_received",
  "closed",
] as const satisfies readonly PurchaseOrderStatus[];

const purchaseOrderStatusLabels: Record<PurchaseOrderStatus, string> = {
  pending_approval: "Pending Approval",
  for_revision: "For Revision",
  approved: "Approved",
  placed: "Placed",
  partially_received: "Partially Received",
  closed: "Closed",
  cancelled: "Cancelled",
};

/**
 * Reads a PR header under a row lock so two PO drafts cannot both pass the
 * open-status check and claim the same demand.
 */
export async function lockPurchaseRequisitionForOrder(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<{
  purchaseRequisitionId: number;
  requestedBy: number;
  status: PurchaseRequisitionStatus;
} | null> {
  const [row] = await tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      requestedBy: purchaseRequisitions.requestedBy,
      status: purchaseRequisitions.status,
    })
    .from(purchaseRequisitions)
    .where(
      eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId),
    )
    .for("update");

  return row ?? null;
}

/** The PR header shown above the PO editor. */
export async function findPurchaseRequisitionSummary(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<{
  purchaseRequisitionId: number;
  requestedByName: string;
  requestedAt: Date;
  requestReason: PurchaseRequisitionReason;
  status: PurchaseRequisitionStatus;
} | null> {
  const [row] = await tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      requestedByName: users.fullName,
      requestedAt: purchaseRequisitions.requestedAt,
      requestReason: purchaseRequisitions.requestReason,
      status: purchaseRequisitions.status,
    })
    .from(purchaseRequisitions)
    .innerJoin(users, eq(users.userId, purchaseRequisitions.requestedBy))
    .where(
      eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId),
    )
    .limit(1);

  return row ?? null;
}

/** Current statuses for the PRs linked to a purchase order event. */
export async function findPurchaseRequisitionStatuses(
  tx: Tx,
  purchaseRequisitionIds: readonly number[],
): Promise<
  {
    purchaseRequisitionId: number;
    status: PurchaseRequisitionStatus;
  }[]
> {
  const ids = [...new Set(purchaseRequisitionIds)];

  if (ids.length === 0) {
    return [];
  }

  return tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      status: purchaseRequisitions.status,
    })
    .from(purchaseRequisitions)
    .where(inArray(purchaseRequisitions.purchaseRequisitionId, ids));
}

/** Linked POs of several PRs in one read, used to decide which rows can be cancelled. */
async function findLinkedPurchaseOrderRows(
  tx: Tx,
  purchaseRequisitionIds: readonly number[],
): Promise<
  {
    purchaseRequisitionId: number;
    purchaseOrderId: number;
    status: PurchaseOrderStatus;
  }[]
> {
  const ids = [...new Set(purchaseRequisitionIds)];

  if (ids.length === 0) {
    return [];
  }

  return tx
    .selectDistinct({
      purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
      purchaseOrderId: purchaseOrders.purchaseOrderId,
      status: purchaseOrders.status,
    })
    .from(purchaseOrders)
    .innerJoin(
      purchaseOrderLines,
      eq(purchaseOrderLines.purchaseOrderId, purchaseOrders.purchaseOrderId),
    )
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .where(inArray(purchaseRequisitionLines.purchaseRequisitionId, ids))
    .orderBy(
      asc(purchaseRequisitionLines.purchaseRequisitionId),
      asc(purchaseOrders.purchaseOrderId),
    );
}

/** Linked POs of one PR, used by the cancellation service's server-side rule. */
export async function findLinkedPurchaseOrderStatuses(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<
  { purchaseOrderId: number; status: PurchaseOrderStatus }[]
> {
  const rows = await findLinkedPurchaseOrderRows(tx, [purchaseRequisitionId]);

  return rows.map((row) => ({
    purchaseOrderId: row.purchaseOrderId,
    status: row.status,
  }));
}

/** Requisitions that a shortage PR was raised for, so cancellation can notify their Custodian. */
export async function findPurchaseRequisitionRequisitionIds(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ requisitionId: requisitionLines.requisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      requisitionLines,
      eq(
        requisitionLines.requisitionLineId,
        purchaseRequisitionLines.requisitionLineId,
      ),
    )
    .where(
      eq(purchaseRequisitionLines.purchaseRequisitionId, purchaseRequisitionId),
    )
    .orderBy(asc(requisitionLines.requisitionId));

  return rows.map((row) => row.requisitionId);
}

/** Inserts a purchase requisition header and returns its new ID. */
export async function insertPurchaseRequisition(
  tx: Tx,
  input: { requestedBy: number; requestReason: PurchaseRequisitionReason },
): Promise<number> {
  const [row] = await tx
    .insert(purchaseRequisitions)
    .values(input)
    .returning({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
    });

  return row.purchaseRequisitionId;
}

/**
 * Inserts the lines of one purchase requisition. A reorder PR line has no
 * requisition line.
 */
export async function insertPurchaseRequisitionLines(
  tx: Tx,
  purchaseRequisitionId: number,
  lines: readonly {
    requisitionLineId: number | null;
    itemId: number;
    requestedQty: string;
  }[],
): Promise<void> {
  if (lines.length === 0) {
    return;
  }

  await tx.insert(purchaseRequisitionLines).values(
    lines.map((line) => ({
      purchaseRequisitionId,
      requisitionLineId: line.requisitionLineId,
      itemId: line.itemId,
      requestedQty: line.requestedQty,
    })),
  );
}

/**
 * An open reorder PR for the item, if any. A second one would raise the same
 * demand twice from the same review. Shortage PRs and POs are coverage, not
 * duplicates, so they are not matched here.
 */
export async function findOpenReorderPurchaseRequisitionForItem(
  tx: Tx,
  itemId: number,
): Promise<number | null> {
  const [row] = await tx
    .select({ purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId })
    .from(purchaseRequisitionLines)
    .innerJoin(
      purchaseRequisitions,
      eq(
        purchaseRequisitions.purchaseRequisitionId,
        purchaseRequisitionLines.purchaseRequisitionId,
      ),
    )
    .where(
      and(
        eq(purchaseRequisitionLines.itemId, itemId),
        isNull(purchaseRequisitionLines.requisitionLineId),
        eq(purchaseRequisitions.requestReason, "reorder"),
        eq(purchaseRequisitions.status, "open"),
      ),
    )
    .orderBy(asc(purchaseRequisitions.purchaseRequisitionId))
    .limit(1);

  return row?.purchaseRequisitionId ?? null;
}

/** Every item with an open reorder PR, with that PR's ID. */
export async function findOpenReorderPurchaseRequisitions(
  tx: Tx,
): Promise<{ itemId: number; purchaseRequisitionId: number }[]> {
  return tx
    .selectDistinct({
      itemId: purchaseRequisitionLines.itemId,
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
    })
    .from(purchaseRequisitionLines)
    .innerJoin(
      purchaseRequisitions,
      eq(
        purchaseRequisitions.purchaseRequisitionId,
        purchaseRequisitionLines.purchaseRequisitionId,
      ),
    )
    .where(
      and(
        isNull(purchaseRequisitionLines.requisitionLineId),
        eq(purchaseRequisitions.requestReason, "reorder"),
        eq(purchaseRequisitions.status, "open"),
      ),
    )
    .orderBy(asc(purchaseRequisitions.purchaseRequisitionId));
}

/**
 * Open PR lines that already cover any of the given requisition lines. A
 * second PR for the same line would create duplicate demand before Purchasing
 * has turned the first one into a PO.
 */
export async function findOpenPurchaseRequisitionLines(
  tx: Tx,
  requisitionLineIds: readonly number[],
): Promise<
  {
    purchaseRequisitionId: number;
    requisitionLineId: number;
    requestedQty: string;
  }[]
> {
  if (requisitionLineIds.length === 0) {
    return [];
  }

  const rows = await tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      requisitionLineId: purchaseRequisitionLines.requisitionLineId,
      requestedQty: purchaseRequisitionLines.requestedQty,
    })
    .from(purchaseRequisitionLines)
    .innerJoin(
      purchaseRequisitions,
      eq(
        purchaseRequisitions.purchaseRequisitionId,
        purchaseRequisitionLines.purchaseRequisitionId,
      ),
    )
    .where(
      and(
        inArray(purchaseRequisitionLines.requisitionLineId, [
          ...new Set(requisitionLineIds),
        ]),
        eq(purchaseRequisitions.status, "open"),
      ),
    );

  return rows.filter(
    (
      row,
    ): row is {
      purchaseRequisitionId: number;
      requisitionLineId: number;
      requestedQty: string;
    } => row.requisitionLineId !== null,
  );
}

/**
 * Committed outstanding PO quantity per requisition line. Only approved,
 * placed, and partially received POs allocate demand; a PO still waiting for
 * Accounting does not.
 */
export async function findAllocatedPurchaseQuantities(
  tx: Tx,
  requisitionLineIds: readonly number[],
): Promise<{ requisitionLineId: number; allocatedQty: string }[]> {
  if (requisitionLineIds.length === 0) {
    return [];
  }

  const acceptedOnLine = sql<string>`coalesce((
    select sum(${supplierReceiptLines.acceptedQty})
    from ${supplierReceiptLines}
    where ${supplierReceiptLines.purchaseOrderLineId} = ${purchaseOrderLines.purchaseOrderLineId}
  ), 0)`;

  const outstandingOnLine = sql<string>`greatest(
    ${purchaseOrderLines.orderedQty}
    - ${purchaseOrderLines.cancelledQty}
    - ${acceptedOnLine},
    0
  )`;

  const rows = await tx
    .select({
      requisitionLineId: purchaseRequisitionLines.requisitionLineId,
      allocatedQty: sql<string>`coalesce(sum(${outstandingOnLine}), 0)::numeric(14, 3)`,
    })
    .from(purchaseOrderLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseOrderLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(
      purchaseOrders,
      eq(purchaseOrders.purchaseOrderId, purchaseOrderLines.purchaseOrderId),
    )
    .where(
      and(
        inArray(purchaseRequisitionLines.requisitionLineId, [
          ...new Set(requisitionLineIds),
        ]),
        inArray(purchaseOrders.status, [
          "approved",
          "placed",
          "partially_received",
        ]),
      ),
    )
    .groupBy(purchaseRequisitionLines.requisitionLineId);

  return rows.filter(
    (row): row is { requisitionLineId: number; allocatedQty: string } =>
      row.requisitionLineId !== null,
  );
}

/**
 * Coverage of every PR line from active PO lines.
 *
 * A draft reserves its quantity so another draft cannot claim the same demand,
 * but only an approved (or later) PO commits demand and can mark the PR
 * covered. Cancelled POs and cancelled PO quantities are never counted.
 */
export async function findPurchaseRequisitionCoverage(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<PurchaseRequisitionCoverageLineDto[]> {
  const coverageFor = (
    statuses: readonly PurchaseOrderStatus[],
  ) => sql<string>`coalesce((
    select sum(greatest(
      ${purchaseOrderLines.orderedQty} - ${purchaseOrderLines.cancelledQty},
      0
    ))
    from ${purchaseOrderLines}
    inner join ${purchaseOrders}
      on ${purchaseOrders.purchaseOrderId} = ${purchaseOrderLines.purchaseOrderId}
    where ${purchaseOrderLines.purchaseRequisitionLineId} = ${purchaseRequisitionLines.purchaseRequisitionLineId}
      and ${inArray(purchaseOrders.status, [...statuses])}
  ), 0)::numeric(14, 3)`;

  const committedQty = coverageFor(COMMITTED_PURCHASE_ORDER_STATUSES);

  return (
    tx
      .select({
        purchaseRequisitionLineId:
          purchaseRequisitionLines.purchaseRequisitionLineId,
        requestedQty: purchaseRequisitionLines.requestedQty,
        committedQty,
        draftQty: coverageFor(DRAFT_PURCHASE_ORDER_STATUSES),
        remainingQty: sql<string>`greatest(
        ${purchaseRequisitionLines.requestedQty} - ${committedQty},
        0
      )::numeric(14, 3)`,
      })
      .from(purchaseRequisitionLines)
      // The join keeps Drizzle from stripping table qualifiers inside the
      // correlated coverage subqueries of a single-table select.
      .innerJoin(
        purchaseRequisitions,
        eq(
          purchaseRequisitions.purchaseRequisitionId,
          purchaseRequisitionLines.purchaseRequisitionId,
        ),
      )
      .where(
        eq(
          purchaseRequisitionLines.purchaseRequisitionId,
          purchaseRequisitionId,
        ),
      )
      .orderBy(asc(purchaseRequisitionLines.purchaseRequisitionLineId))
  );
}

/** Moves a PR between open, covered, and cancelled. */
export async function setPurchaseRequisitionStatus(
  tx: Tx,
  purchaseRequisitionId: number,
  status: "open" | "covered" | "cancelled",
): Promise<void> {
  await tx
    .update(purchaseRequisitions)
    .set({ status })
    .where(
      eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionId),
    );
}

/** The oldest open PR touching a requisition, used by the detail-page context. */
export async function findOpenPurchaseRequisitionForRequisition(
  tx: Tx,
  requisitionId: number,
): Promise<{
  purchaseRequisitionId: number;
  requestedAt: Date;
  status: PurchaseRequisitionStatus;
} | null> {
  const [row] = await tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      requestedAt: purchaseRequisitions.requestedAt,
      status: purchaseRequisitions.status,
    })
    .from(purchaseRequisitions)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionId,
        purchaseRequisitions.purchaseRequisitionId,
      ),
    )
    .innerJoin(
      requisitionLines,
      eq(
        requisitionLines.requisitionLineId,
        purchaseRequisitionLines.requisitionLineId,
      ),
    )
    .where(
      and(
        eq(requisitionLines.requisitionId, requisitionId),
        eq(purchaseRequisitions.status, "open"),
      ),
    )
    .orderBy(
      asc(purchaseRequisitions.requestedAt),
      asc(purchaseRequisitions.purchaseRequisitionId),
    )
    .limit(1);

  return row ?? null;
}

/** Open PRs with their lines, oldest first, for the purchasing queue. */
export async function findPurchaseRequisitions(
  tx: Tx,
  options: {
    status?: PurchaseRequisitionStatus;
    purchaseRequisitionId?: number;
    /** Only these PRs; an empty list returns none. */
    purchaseRequisitionIds?: readonly number[];
    /** Newest first for the shared register; queues keep oldest first. */
    newestFirst?: boolean;
    limit: number;
  },
): Promise<PurchaseRequisitionDto[]> {
  const conditions = [];

  if (options.status) {
    conditions.push(eq(purchaseRequisitions.status, options.status));
  }

  if (options.purchaseRequisitionId !== undefined) {
    conditions.push(
      eq(
        purchaseRequisitions.purchaseRequisitionId,
        options.purchaseRequisitionId,
      ),
    );
  }

  if (options.purchaseRequisitionIds !== undefined) {
    if (options.purchaseRequisitionIds.length === 0) {
      return [];
    }

    conditions.push(
      inArray(purchaseRequisitions.purchaseRequisitionId, [
        ...new Set(options.purchaseRequisitionIds),
      ]),
    );
  }

  const headers = await tx
    .select({
      purchaseRequisitionId: purchaseRequisitions.purchaseRequisitionId,
      requestedBy: purchaseRequisitions.requestedBy,
      requestedByName: users.fullName,
      requestedAt: purchaseRequisitions.requestedAt,
      requestReason: purchaseRequisitions.requestReason,
      status: purchaseRequisitions.status,
    })
    .from(purchaseRequisitions)
    .innerJoin(users, eq(users.userId, purchaseRequisitions.requestedBy))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      options.newestFirst
        ? desc(purchaseRequisitions.requestedAt)
        : asc(purchaseRequisitions.requestedAt),
      options.newestFirst
        ? desc(purchaseRequisitions.purchaseRequisitionId)
        : asc(purchaseRequisitions.purchaseRequisitionId),
    )
    .limit(options.limit);

  if (headers.length === 0) {
    return [];
  }

  const ids = headers.map((header) => header.purchaseRequisitionId);
  const committedQty = sql<string>`coalesce((
    select sum(greatest(
      ${purchaseOrderLines.orderedQty} - ${purchaseOrderLines.cancelledQty},
      0
    ))
    from ${purchaseOrderLines}
    inner join ${purchaseOrders}
      on ${purchaseOrders.purchaseOrderId} = ${purchaseOrderLines.purchaseOrderId}
    where ${purchaseOrderLines.purchaseRequisitionLineId} = ${purchaseRequisitionLines.purchaseRequisitionLineId}
      and ${inArray(purchaseOrders.status, [...COMMITTED_PURCHASE_ORDER_STATUSES])}
  ), 0)::numeric(14, 3)`;

  const [lines, reopenRows, linkedOrderRows] = await Promise.all([
    tx
      .select({
        purchaseRequisitionLineId:
          purchaseRequisitionLines.purchaseRequisitionLineId,
        purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
        requisitionLineId: purchaseRequisitionLines.requisitionLineId,
        requisitionId: requisitionLines.requisitionId,
        itemId: items.itemId,
        itemCode: items.itemCode,
        itemName: items.itemName,
        unit: items.unit,
        requestedQty: purchaseRequisitionLines.requestedQty,
        committedQty,
        remainingQty: sql<string>`greatest(
          ${purchaseRequisitionLines.requestedQty} - ${committedQty},
          0
        )::numeric(14, 3)`,
      })
      .from(purchaseRequisitionLines)
      .innerJoin(items, eq(items.itemId, purchaseRequisitionLines.itemId))
      .leftJoin(
        requisitionLines,
        eq(
          requisitionLines.requisitionLineId,
          purchaseRequisitionLines.requisitionLineId,
        ),
      )
      .where(inArray(purchaseRequisitionLines.purchaseRequisitionId, ids))
      .orderBy(asc(purchaseRequisitionLines.purchaseRequisitionLineId)),
    tx
      .select({
        purchaseRequisitionId: auditLog.entityId,
        reopenedAt: max(auditLog.occurredAt),
      })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entityType, "purchase_requisitions"),
          eq(auditLog.action, "purchase_requisition.reopen"),
          inArray(auditLog.entityId, ids),
        ),
      )
      .groupBy(auditLog.entityId),
    findLinkedPurchaseOrderRows(tx, ids),
  ]);

  const linesByPr = new Map<number, PurchaseRequisitionDto["lines"]>();

  for (const line of lines) {
    const list = linesByPr.get(line.purchaseRequisitionId) ?? [];
    list.push(line);
    linesByPr.set(line.purchaseRequisitionId, list);
  }

  const reopenedAtByPr = new Map(
    reopenRows.map((row) => [row.purchaseRequisitionId, row.reopenedAt]),
  );
  const blockingOrderByPr = new Map<
    number,
    { purchaseOrderId: number; status: PurchaseOrderStatus }
  >();

  for (const row of linkedOrderRows) {
    if (
      !(CANCELLATION_BLOCKING_STATUSES as readonly PurchaseOrderStatus[]).includes(
        row.status,
      ) ||
      blockingOrderByPr.has(row.purchaseRequisitionId)
    ) {
      continue;
    }

    blockingOrderByPr.set(row.purchaseRequisitionId, row);
  }

  return headers.map((header) => {
    const blockingOrder = blockingOrderByPr.get(
      header.purchaseRequisitionId,
    );

    return {
      ...header,
      reopenedAt: reopenedAtByPr.get(header.purchaseRequisitionId) ?? null,
      canCancel: blockingOrder === undefined,
      cancelBlockedReason:
        blockingOrder === undefined
          ? null
          : `Purchase order #${blockingOrder.purchaseOrderId} is ${purchaseOrderStatusLabels[blockingOrder.status]}. Discard or settle it first.`,
      lines: linesByPr.get(header.purchaseRequisitionId) ?? [],
    };
  });
}

/** Open shortage and reorder PRs, oldest first. */
export async function findOpenPurchaseRequisitions(
  tx: Tx,
  limit: number,
): Promise<PurchaseRequisitionDto[]> {
  return findPurchaseRequisitions(tx, { status: "open", limit });
}

/** One purchase request in any status, with its lines and cancellation guard. */
export async function findPurchaseRequisitionById(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<PurchaseRequisitionDto | null> {
  const [row] = await findPurchaseRequisitions(tx, {
    purchaseRequisitionId,
    limit: 1,
  });

  return row ?? null;
}

/**
 * PR lines with the quantity already allocated to active PO drafts or POs.
 * This is the source list for preparing a PO; it excludes closed PRs and
 * cancelled POs.
 */
export async function findPurchaseRequisitionLinesForOrder(
  tx: Tx,
  purchaseRequisitionId: number,
  options: {
    /** Leave this PO's own active lines out when editing an existing PO. */
    excludePurchaseOrderId?: number;
    /** Editing an existing PO may continue after the PR is covered. */
    requireOpen?: boolean;
  } = {},
): Promise<PurchaseOrderSourceLineDto[]> {
  const excludePo =
    options.excludePurchaseOrderId === undefined
      ? sql``
      : sql`and ${purchaseOrderLines.purchaseOrderId} <> ${options.excludePurchaseOrderId}`;

  const activeCoverage = sql<string>`coalesce((
    select sum(greatest(
      ${purchaseOrderLines.orderedQty} - ${purchaseOrderLines.cancelledQty},
      0
    ))
    from ${purchaseOrderLines}
    inner join ${purchaseOrders}
      on ${purchaseOrders.purchaseOrderId} = ${purchaseOrderLines.purchaseOrderId}
    where ${purchaseOrderLines.purchaseRequisitionLineId} = ${purchaseRequisitionLines.purchaseRequisitionLineId}
      and ${inArray(purchaseOrders.status, ORDERED_PURCHASE_ORDER_STATUSES)}
      ${excludePo}
  ), 0)::numeric(14, 3)`;

  const conditions = [
    eq(purchaseRequisitionLines.purchaseRequisitionId, purchaseRequisitionId),
    ...(options.requireOpen === false ? [] : [eq(purchaseRequisitions.status, "open")]),
  ];

  return tx
    .select({
      purchaseRequisitionLineId: purchaseRequisitionLines.purchaseRequisitionLineId,
      purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
      requisitionLineId: purchaseRequisitionLines.requisitionLineId,
      requisitionId: requisitionLines.requisitionId,
      itemId: items.itemId,
      itemCode: items.itemCode,
      itemName: items.itemName,
      unit: items.unit,
      requestedQty: purchaseRequisitionLines.requestedQty,
      allocatedQty: activeCoverage,
      remainingQty: sql<string>`greatest(
        ${purchaseRequisitionLines.requestedQty} - ${activeCoverage},
        0
      )::numeric(14, 3)`,
    })
    .from(purchaseRequisitionLines)
    .innerJoin(
      purchaseRequisitions,
      eq(purchaseRequisitions.purchaseRequisitionId, purchaseRequisitionLines.purchaseRequisitionId),
    )
    .leftJoin(
      requisitionLines,
      eq(requisitionLines.requisitionLineId, purchaseRequisitionLines.requisitionLineId),
    )
    .innerJoin(items, eq(items.itemId, purchaseRequisitionLines.itemId))
    .where(and(...conditions))
    .orderBy(asc(purchaseRequisitionLines.purchaseRequisitionLineId));
}

/** The create-PO source list; only open PRs are valid. */
export async function findOpenPurchaseRequisitionLinesForOrder(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<PurchaseOrderSourceLineDto[]> {
  return findPurchaseRequisitionLinesForOrder(tx, purchaseRequisitionId, {
    requireOpen: true,
  });
}

/** Locks PR lines in ascending ID order so two quotes or PO drafts cannot claim the same demand. */
export async function lockPurchaseRequisitionLines(
  tx: Tx,
  purchaseRequisitionLineIds: readonly number[],
): Promise<
  { purchaseRequisitionLineId: number; purchaseRequisitionId: number }[]
> {
  const ids = [...new Set(purchaseRequisitionLineIds)].sort((a, b) => a - b);

  if (ids.length === 0) {
    return [];
  }

  return tx
    .select({
      purchaseRequisitionLineId: purchaseRequisitionLines.purchaseRequisitionLineId,
      purchaseRequisitionId: purchaseRequisitionLines.purchaseRequisitionId,
    })
    .from(purchaseRequisitionLines)
    .where(inArray(purchaseRequisitionLines.purchaseRequisitionLineId, ids))
    .orderBy(asc(purchaseRequisitionLines.purchaseRequisitionLineId))
    .for("update");
}
