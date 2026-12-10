import "server-only";

import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import type { Tx } from "@/db";
import {
  items,
  purchaseOrderRevisions,
  purchaseOrders,
  purchaseRequisitionLines,
  supplierQuoteLines,
  supplierQuotes,
  suppliers,
  users,
} from "@/db/schema";

import type {
  SupplierQuoteDto,
  SupplierQuoteLineDto,
  SupplierQuoteUsageDto,
} from "../types/purchasing.dto";
import { groupLatestQuotes } from "../utils/supplier-quote.util";

const quoteColumns = {
  quoteId: supplierQuotes.quoteId,
  purchaseRequisitionId: supplierQuotes.purchaseRequisitionId,
  supplierId: supplierQuotes.supplierId,
  supplierName: suppliers.supplierName,
  versionNo: supplierQuotes.versionNo,
  deliveryTerms: supplierQuotes.deliveryTerms,
  deliveryFee: supplierQuotes.deliveryFee,
  discount: supplierQuotes.discount,
  leadTimeDays: supplierQuotes.leadTimeDays,
  expectedDeliveryDate: supplierQuotes.expectedDeliveryDate,
  availabilityNote: supplierQuotes.availabilityNote,
  recordedBy: supplierQuotes.recordedBy,
  recordedByName: users.fullName,
  recordedAt: supplierQuotes.recordedAt,
};

const quoteLineColumns = {
  quoteLineId: supplierQuoteLines.quoteLineId,
  quoteId: supplierQuoteLines.quoteId,
  purchaseRequisitionLineId: supplierQuoteLines.purchaseRequisitionLineId,
  itemId: items.itemId,
  itemCode: items.itemCode,
  itemName: items.itemName,
  unit: items.unit,
  requestedQty: purchaseRequisitionLines.requestedQty,
  quotedQty: supplierQuoteLines.quotedQty,
  unitPrice: supplierQuoteLines.unitPrice,
};

export type SupplierQuoteInputRow = {
  purchaseRequisitionId: number;
  supplierId: number;
  versionNo: number;
  deliveryTerms: string | null;
  deliveryFee: string;
  discount: string;
  leadTimeDays: number | null;
  expectedDeliveryDate: Date | null;
  availabilityNote: string | null;
  recordedBy: number;
};

function selectQuoteHeaders(tx: Tx) {
  return tx
    .select(quoteColumns)
    .from(supplierQuotes)
    .innerJoin(
      suppliers,
      eq(suppliers.supplierId, supplierQuotes.supplierId),
    )
    .innerJoin(users, eq(users.userId, supplierQuotes.recordedBy));
}

async function selectQuoteLines(
  tx: Tx,
  quoteIds: readonly number[],
): Promise<SupplierQuoteLineDto[]> {
  if (quoteIds.length === 0) {
    return [];
  }

  return tx
    .select(quoteLineColumns)
    .from(supplierQuoteLines)
    .innerJoin(
      purchaseRequisitionLines,
      eq(
        purchaseRequisitionLines.purchaseRequisitionLineId,
        supplierQuoteLines.purchaseRequisitionLineId,
      ),
    )
    .innerJoin(items, eq(items.itemId, purchaseRequisitionLines.itemId))
    .where(inArray(supplierQuoteLines.quoteId, [...quoteIds]))
    .orderBy(asc(supplierQuoteLines.quoteLineId));
}

/** Groups quote lines under their headers without exposing a partial quote. */
function attachQuoteLines<
  T extends { quoteId: number },
>(
  headers: readonly T[],
  lines: readonly SupplierQuoteLineDto[],
): (T & { lines: SupplierQuoteLineDto[] })[] {
  const linesByQuote = new Map<number, SupplierQuoteLineDto[]>();

  for (const line of lines) {
    const list = linesByQuote.get(line.quoteId) ?? [];
    list.push(line);
    linesByQuote.set(line.quoteId, list);
  }

  return headers.map((header) => ({
    ...header,
    lines: linesByQuote.get(header.quoteId) ?? [],
  }));
}

/** Every quote version for one PR, newest version first per supplier. */
export async function findQuotesForPr(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<SupplierQuoteDto[]> {
  const headers = await selectQuoteHeaders(tx)
    .where(eq(supplierQuotes.purchaseRequisitionId, purchaseRequisitionId))
    .orderBy(asc(suppliers.supplierName), desc(supplierQuotes.versionNo));

  if (headers.length === 0) {
    return [];
  }

  const lines = await selectQuoteLines(
    tx,
    headers.map((header) => header.quoteId),
  );

  return attachQuoteLines(headers, lines);
}

/** The highest version for each supplier on one PR, sorted by supplier name. */
export async function findLatestQuotePerSupplier(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<SupplierQuoteDto[]> {
  return groupLatestQuotes(await findQuotesForPr(tx, purchaseRequisitionId));
}

/** One quote with its lines, or null when it no longer exists. */
export async function findQuoteForPo(
  tx: Tx,
  quoteId: number,
): Promise<SupplierQuoteDto | null> {
  const [header] = await selectQuoteHeaders(tx)
    .where(eq(supplierQuotes.quoteId, quoteId))
    .limit(1);

  if (!header) {
    return null;
  }

  const lines = await selectQuoteLines(tx, [quoteId]);

  const [quote] = attachQuoteLines([header], lines);

  return quote ?? null;
}

/** The next append-only version for one (PR, supplier), starting at 1. */
export async function findNextQuoteVersion(
  tx: Tx,
  purchaseRequisitionId: number,
  supplierId: number,
): Promise<number> {
  const [row] = await tx
    .select({
      nextVersion: sql<number>`coalesce(max(${supplierQuotes.versionNo}), 0) + 1`,
    })
    .from(supplierQuotes)
    .where(
      and(
        eq(supplierQuotes.purchaseRequisitionId, purchaseRequisitionId),
        eq(supplierQuotes.supplierId, supplierId),
      ),
    );

  return Number(row?.nextVersion ?? 1);
}

/** Inserts one quote header and returns its new ID. */
export async function insertQuote(
  tx: Tx,
  input: SupplierQuoteInputRow,
): Promise<number> {
  const [row] = await tx
    .insert(supplierQuotes)
    .values(input)
    .returning({ quoteId: supplierQuotes.quoteId });

  return row.quoteId;
}

/** Inserts the quoted lines for a quote header. */
export async function insertQuoteLines(
  tx: Tx,
  quoteId: number,
  lines: readonly {
    purchaseRequisitionLineId: number;
    quotedQty: string;
    unitPrice: string;
  }[],
): Promise<{ quoteLineId: number }[]> {
  if (lines.length === 0) {
    return [];
  }

  return tx
    .insert(supplierQuoteLines)
    .values(
      lines.map((line) => ({
        quoteId,
        purchaseRequisitionLineId: line.purchaseRequisitionLineId,
        quotedQty: line.quotedQty,
        unitPrice: line.unitPrice,
      })),
    )
    .returning({ quoteLineId: supplierQuoteLines.quoteLineId });
}

async function selectQuoteUsage(
  tx: Tx,
  condition: SQL,
): Promise<SupplierQuoteUsageDto[]> {
  return tx
    .select({
      quoteId: supplierQuotes.quoteId,
      supplierId: supplierQuotes.supplierId,
      quoteVersionNo: supplierQuotes.versionNo,
      purchaseOrderId: purchaseOrderRevisions.purchaseOrderId,
      versionNo: purchaseOrderRevisions.versionNo,
      status: purchaseOrders.status,
    })
    .from(purchaseOrderRevisions)
    .innerJoin(
      supplierQuotes,
      eq(supplierQuotes.quoteId, purchaseOrderRevisions.sourceQuoteId),
    )
    .innerJoin(
      purchaseOrders,
      eq(
        purchaseOrders.purchaseOrderId,
        purchaseOrderRevisions.purchaseOrderId,
      ),
    )
    .where(condition)
    .orderBy(
      desc(purchaseOrderRevisions.purchaseOrderId),
      desc(purchaseOrderRevisions.versionNo),
    );
}

/** Every PO version prepared from one quote, newest first. */
export async function findQuoteUsage(
  tx: Tx,
  quoteId: number,
): Promise<SupplierQuoteUsageDto[]> {
  return selectQuoteUsage(
    tx,
    eq(purchaseOrderRevisions.sourceQuoteId, quoteId),
  );
}

/** Every PO version prepared from any quote on one PR, newest first. */
export async function findQuoteUsageForPr(
  tx: Tx,
  purchaseRequisitionId: number,
): Promise<SupplierQuoteUsageDto[]> {
  return selectQuoteUsage(
    tx,
    eq(supplierQuotes.purchaseRequisitionId, purchaseRequisitionId),
  );
}
