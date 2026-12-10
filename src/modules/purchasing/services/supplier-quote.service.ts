import "server-only";

import type { Tx } from "@/db";
import {
  BlockedActionError,
  recordAudit,
  runBusinessEvent,
  type AppUser,
} from "@/modules/core";
import { compareQuantities } from "@/modules/inventory";

import {
  findNextQuoteVersion,
  findQuoteForPo,
  insertQuote,
  insertQuoteLines,
} from "../repositories/supplier-quote.repository";
import {
  lockPurchaseRequisitionForOrder,
  lockPurchaseRequisitionLines,
} from "../repositories/purchase-requisition.repository";
import { findSupplierById } from "../repositories/supplier.repository";
import type {
  CreateSupplierQuoteDto,
  ReviseSupplierQuoteDto,
} from "../schemas/supplier-quote.dto";
import { lineTotalCents, moneyToCents, sumCents } from "../utils/money.util";

type QuoteAction = "supplier_quote.create" | "supplier_quote.revise";

type QuoteLineInput = {
  purchaseRequisitionLineId: number;
  quotedQty: string;
  unitPrice: string;
};

export type SupplierQuoteResult = {
  quoteId: number;
  versionNo: number;
  purchaseRequisitionId: number;
};

function blocked(
  action: QuoteAction,
  entityId: number,
  message: string,
  details?: Record<string, unknown>,
): BlockedActionError {
  return new BlockedActionError(message, {
    entityType: "supplier_quotes",
    entityId,
    action,
    details,
  });
}

function assertDeliveryFee(
  action: QuoteAction,
  entityId: number,
  deliveryFee: string,
): void {
  let cents: number;

  try {
    cents = moneyToCents(deliveryFee);
  } catch {
    throw blocked(action, entityId, "Enter a valid delivery fee.", {
      deliveryFee,
    });
  }

  if (cents < 0) {
    throw blocked(action, entityId, "The delivery fee cannot be negative.", {
      deliveryFee,
    });
  }
}

/**
 * The discount is an order-level amount that may not exceed the quoted goods
 * value, so the grand total can never go negative.
 */
function assertDiscount(
  action: QuoteAction,
  entityId: number,
  discount: string,
  lines: readonly QuoteLineInput[],
): void {
  let cents: number;

  try {
    cents = moneyToCents(discount);
  } catch {
    throw blocked(action, entityId, "Enter a valid discount.", { discount });
  }

  if (cents < 0) {
    throw blocked(action, entityId, "The discount cannot be negative.", {
      discount,
    });
  }

  const goodsCents = sumCents(
    lines.map((line) => lineTotalCents(line.quotedQty, line.unitPrice)),
  );

  if (cents > goodsCents) {
    throw blocked(
      action,
      entityId,
      "The discount cannot exceed the goods total.",
      { discount, goodsCents },
    );
  }
}

function isAboveZero(value: string, zero: string): boolean {
  try {
    return compareQuantities(value, zero) > 0;
  } catch {
    return false;
  }
}

/**
 * Checks that every submitted line belongs to the PR, locks the rows in ID
 * order, and rejects a duplicate or non-positive quantity or price.
 */
async function validateQuoteLines(
  tx: Tx,
  action: QuoteAction,
  purchaseRequisitionId: number,
  submitted: readonly QuoteLineInput[],
): Promise<QuoteLineInput[]> {
  if (submitted.length === 0) {
    throw blocked(action, 0, "Add at least one item to the quote.", {
      purchaseRequisitionId,
    });
  }

  const lineIds = submitted.map((line) => line.purchaseRequisitionLineId);

  if (new Set(lineIds).size !== lineIds.length) {
    throw blocked(
      action,
      0,
      "Each purchase request line may appear only once on a quote.",
      { purchaseRequisitionId },
    );
  }

  const locked = await lockPurchaseRequisitionLines(tx, lineIds);

  if (locked.length !== lineIds.length) {
    throw blocked(action, 0, "One or more lines no longer exist.", {
      purchaseRequisitionId,
    });
  }

  for (const line of locked) {
    if (line.purchaseRequisitionId !== purchaseRequisitionId) {
      throw blocked(
        action,
        0,
        "One or more lines do not belong to this purchase request.",
        {
          purchaseRequisitionId,
          purchaseRequisitionLineId: line.purchaseRequisitionLineId,
        },
      );
    }
  }

  for (const line of submitted) {
    if (!isAboveZero(line.quotedQty, "0")) {
      throw blocked(
        action,
        0,
        "The quoted quantity must be above zero.",
        {
          purchaseRequisitionId,
          purchaseRequisitionLineId: line.purchaseRequisitionLineId,
        },
      );
    }

    if (!isAboveZero(line.unitPrice, "0.00")) {
      throw blocked(action, 0, "The unit price must be above zero.", {
        purchaseRequisitionId,
        purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      });
    }
  }

  return submitted.map((line) => ({
    purchaseRequisitionLineId: line.purchaseRequisitionLineId,
    quotedQty: line.quotedQty,
    unitPrice: line.unitPrice,
  }));
}

/**
 * Records a supplier offer on an open purchase request. The first quote for a
 * supplier is version 1; later offers append a higher version. A quote never
 * reserves quantity or changes the PR status.
 */
export async function createSupplierQuoteService(
  actor: AppUser,
  dto: CreateSupplierQuoteDto,
): Promise<SupplierQuoteResult> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "purchasing_staff") {
      throw blocked(
        "supplier_quote.create",
        0,
        "Only Purchasing Staff can record a supplier quote.",
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          supplierId: dto.supplierId,
        },
      );
    }

    assertDeliveryFee(
      "supplier_quote.create",
      0,
      dto.deliveryFee,
    );

    const purchaseRequisition = await lockPurchaseRequisitionForOrder(
      tx,
      dto.purchaseRequisitionId,
    );

    if (!purchaseRequisition) {
      throw blocked(
        "supplier_quote.create",
        0,
        "The purchase request no longer exists.",
        { purchaseRequisitionId: dto.purchaseRequisitionId },
      );
    }

    if (purchaseRequisition.status !== "open") {
      throw blocked(
        "supplier_quote.create",
        0,
        "Only an open purchase request can have supplier quotes.",
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          status: purchaseRequisition.status,
        },
      );
    }

    const supplier = await findSupplierById(tx, dto.supplierId);

    if (!supplier) {
      throw blocked(
        "supplier_quote.create",
        0,
        "The selected supplier no longer exists.",
        {
          purchaseRequisitionId: dto.purchaseRequisitionId,
          supplierId: dto.supplierId,
        },
      );
    }

    const lines = await validateQuoteLines(
      tx,
      "supplier_quote.create",
      dto.purchaseRequisitionId,
      dto.lines,
    );
    assertDiscount("supplier_quote.create", 0, dto.discount, lines);
    const versionNo = await findNextQuoteVersion(
      tx,
      dto.purchaseRequisitionId,
      supplier.supplierId,
    );
    const quoteId = await insertQuote(tx, {
      purchaseRequisitionId: dto.purchaseRequisitionId,
      supplierId: supplier.supplierId,
      versionNo,
      deliveryTerms: dto.deliveryTerms,
      deliveryFee: dto.deliveryFee,
      discount: dto.discount,
      leadTimeDays: dto.leadTimeDays,
      expectedDeliveryDate: dto.expectedDeliveryDate,
      availabilityNote: dto.availabilityNote,
      recordedBy: actor.userId,
    });

    await insertQuoteLines(tx, quoteId, lines);

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "supplier_quotes",
      entityId: quoteId,
      action: "supplier_quote.create",
      details: {
        purchaseRequisitionId: dto.purchaseRequisitionId,
        supplierId: supplier.supplierId,
        versionNo,
        deliveryFee: dto.deliveryFee,
        discount: dto.discount,
        lineCount: lines.length,
      },
    });

    return {
      quoteId,
      versionNo,
      purchaseRequisitionId: dto.purchaseRequisitionId,
    };
  });
}

/**
 * Appends a revised offer for the stored quote's PR and supplier. The browser
 * cannot move a quote to another PR or supplier; it only supplies new terms and
 * prices.
 */
export async function reviseSupplierQuoteService(
  actor: AppUser,
  dto: ReviseSupplierQuoteDto,
): Promise<SupplierQuoteResult> {
  return runBusinessEvent(actor.userId, async (tx) => {
    if (actor.role !== "purchasing_staff") {
      throw blocked(
        "supplier_quote.revise",
        dto.quoteId,
        "Only Purchasing Staff can revise a supplier quote.",
        { quoteId: dto.quoteId },
      );
    }

    assertDeliveryFee("supplier_quote.revise", dto.quoteId, dto.deliveryFee);

    const existing = await findQuoteForPo(tx, dto.quoteId);

    if (!existing) {
      throw blocked(
        "supplier_quote.revise",
        dto.quoteId,
        "The supplier quote no longer exists.",
        { quoteId: dto.quoteId },
      );
    }

    const purchaseRequisition = await lockPurchaseRequisitionForOrder(
      tx,
      existing.purchaseRequisitionId,
    );

    if (!purchaseRequisition) {
      throw blocked(
        "supplier_quote.revise",
        dto.quoteId,
        "The purchase request no longer exists.",
        { purchaseRequisitionId: existing.purchaseRequisitionId },
      );
    }

    if (purchaseRequisition.status !== "open") {
      throw blocked(
        "supplier_quote.revise",
        dto.quoteId,
        "Only an open purchase request can have supplier quotes.",
        {
          purchaseRequisitionId: existing.purchaseRequisitionId,
          status: purchaseRequisition.status,
        },
      );
    }

    const supplier = await findSupplierById(tx, existing.supplierId);

    if (!supplier) {
      throw blocked(
        "supplier_quote.revise",
        dto.quoteId,
        "The supplier no longer exists.",
        { supplierId: existing.supplierId },
      );
    }

    const lines = await validateQuoteLines(
      tx,
      "supplier_quote.revise",
      existing.purchaseRequisitionId,
      dto.lines,
    );
    assertDiscount("supplier_quote.revise", dto.quoteId, dto.discount, lines);
    const versionNo = await findNextQuoteVersion(
      tx,
      existing.purchaseRequisitionId,
      existing.supplierId,
    );
    const quoteId = await insertQuote(tx, {
      purchaseRequisitionId: existing.purchaseRequisitionId,
      supplierId: existing.supplierId,
      versionNo,
      deliveryTerms: dto.deliveryTerms,
      deliveryFee: dto.deliveryFee,
      discount: dto.discount,
      leadTimeDays: dto.leadTimeDays,
      expectedDeliveryDate: dto.expectedDeliveryDate,
      availabilityNote: dto.availabilityNote,
      recordedBy: actor.userId,
    });

    await insertQuoteLines(tx, quoteId, lines);

    await recordAudit(tx, {
      actorUserId: actor.userId,
      entityType: "supplier_quotes",
      entityId: quoteId,
      action: "supplier_quote.revise",
      details: {
        previousQuoteId: dto.quoteId,
        purchaseRequisitionId: existing.purchaseRequisitionId,
        supplierId: existing.supplierId,
        versionNo,
        deliveryFee: dto.deliveryFee,
        discount: dto.discount,
        lineCount: lines.length,
      },
    });

    return {
      quoteId,
      versionNo,
      purchaseRequisitionId: existing.purchaseRequisitionId,
    };
  });
}
