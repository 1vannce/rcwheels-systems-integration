import "server-only";

import type { Tx } from "@/db";
import { BlockedActionError } from "@/modules/core";

import { findQuoteForPo } from "../repositories/supplier-quote.repository";
import type { PurchaseOrderSnapshotSourceQuote } from "../types/purchasing.dto";
import { buildSourceQuoteSnapshot } from "../utils/purchase-order-snapshot.util";

type SourceQuoteAction = "purchase_order.create" | "purchase_order.revise";

/**
 * Resolves the quote a PO version is prepared from. A quote must exist, belong
 * to the same PR, and name the same supplier; a manual PO returns nulls.
 */
export async function resolvePurchaseOrderSourceQuote(
  tx: Tx,
  input: {
    sourceQuoteId: number | null | undefined;
    purchaseRequisitionId: number;
    supplierId: number;
    action: SourceQuoteAction;
    entityId: number;
  },
): Promise<{
  sourceQuoteId: number | null;
  sourceQuote: PurchaseOrderSnapshotSourceQuote | null;
}> {
  if (input.sourceQuoteId === undefined || input.sourceQuoteId === null) {
    return { sourceQuoteId: null, sourceQuote: null };
  }

  const quote = await findQuoteForPo(tx, input.sourceQuoteId);

  if (!quote) {
    throw blocked(input, "The selected supplier quote no longer exists.", {
      sourceQuoteId: input.sourceQuoteId,
    });
  }

  if (quote.purchaseRequisitionId !== input.purchaseRequisitionId) {
    throw blocked(
      input,
      "The selected quote does not belong to this purchase request.",
      {
        sourceQuoteId: input.sourceQuoteId,
        quotePurchaseRequisitionId: quote.purchaseRequisitionId,
      },
    );
  }

  if (quote.supplierId !== input.supplierId) {
    throw blocked(input, "The selected quote belongs to another supplier.", {
      sourceQuoteId: input.sourceQuoteId,
      quoteSupplierId: quote.supplierId,
    });
  }

  return {
    sourceQuoteId: quote.quoteId,
    sourceQuote: buildSourceQuoteSnapshot(quote),
  };
}

function blocked(
  input: {
    purchaseRequisitionId: number;
    supplierId: number;
    action: SourceQuoteAction;
    entityId: number;
  },
  message: string,
  details: Record<string, unknown>,
): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "purchase_orders",
    entityId: input.entityId,
    action: input.action,
    details: {
      purchaseRequisitionId: input.purchaseRequisitionId,
      supplierId: input.supplierId,
      ...details,
    },
  });
}
