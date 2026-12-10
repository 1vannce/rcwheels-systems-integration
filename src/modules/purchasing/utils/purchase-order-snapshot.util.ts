import type {
  PurchaseOrderSnapshot,
  PurchaseOrderSnapshotLine,
  PurchaseOrderSnapshotSourceQuote,
  SupplierDto,
  SupplierQuoteDto,
} from "../types/purchasing.dto";
import { moneyToCents, quantityToThousandths } from "./money.util";

/** Freezes the supplier quote header and line prices into a PO version. */
export function buildSourceQuoteSnapshot(
  quote: SupplierQuoteDto,
): PurchaseOrderSnapshotSourceQuote {
  return {
    quoteId: quote.quoteId,
    supplierId: quote.supplierId,
    versionNo: quote.versionNo,
    deliveryTerms: quote.deliveryTerms,
    leadTimeDays: quote.leadTimeDays,
    expectedDeliveryDate: quote.expectedDeliveryDate
      ? quote.expectedDeliveryDate.toISOString().slice(0, 10)
      : null,
    lines: quote.lines.map((line) => ({
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      quotedQty: line.quotedQty,
      unitPrice: line.unitPrice,
    })),
  };
}

/** Returns a normalized, deterministic snapshot of a PO version. */
export function buildPurchaseOrderSnapshot(input: {
  supplier: SupplierDto;
  deliveryTerms: string | null;
  deliveryFee?: string;
  discount?: string;
  sourceQuote?: PurchaseOrderSnapshotSourceQuote | null;
  lines: PurchaseOrderSnapshotLine[];
}): PurchaseOrderSnapshot {
  const lines = [...input.lines]
    .sort((a, b) => a.purchaseRequisitionLineId - b.purchaseRequisitionLineId)
    .map((line) => ({
      purchaseRequisitionLineId: line.purchaseRequisitionLineId,
      itemId: line.itemId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      orderedQty: line.orderedQty,
      unitPrice: line.unitPrice,
    }));

  return {
    supplier: {
      supplierId: input.supplier.supplierId,
      supplierName: input.supplier.supplierName,
      contactPerson: input.supplier.contactPerson,
      contactDetails: input.supplier.contactDetails,
      address: input.supplier.address,
    },
    deliveryTerms: input.deliveryTerms,
    deliveryFee: input.deliveryFee ?? "0.00",
    discount: input.discount ?? "0.00",
    sourceQuote: input.sourceQuote ?? null,
    lines,
  };
}

/** Serializes a PO snapshot for `purchase_order_revisions.snapshot`. */
export function serializePurchaseOrderSnapshot(input: {
  supplier: SupplierDto;
  deliveryTerms: string | null;
  deliveryFee?: string;
  discount?: string;
  sourceQuote?: PurchaseOrderSnapshotSourceQuote | null;
  lines: PurchaseOrderSnapshotLine[];
}): string {
  return JSON.stringify(buildPurchaseOrderSnapshot(input));
}

function isSnapshotLine(value: unknown): value is PurchaseOrderSnapshotLine {
  if (!value || typeof value !== "object") {
    return false;
  }

  const line = value as Partial<PurchaseOrderSnapshotLine>;

  if (
    typeof line.purchaseRequisitionLineId !== "number" ||
    typeof line.itemId !== "number" ||
    typeof line.itemCode !== "string" ||
    typeof line.itemName !== "string" ||
    typeof line.unit !== "string" ||
    typeof line.orderedQty !== "string" ||
    typeof line.unitPrice !== "string"
  ) {
    return false;
  }

  try {
    quantityToThousandths(line.orderedQty);
    moneyToCents(line.unitPrice);
  } catch {
    return false;
  }

  return true;
}

function isSourceQuote(value: unknown): value is PurchaseOrderSnapshotSourceQuote {
  if (!value || typeof value !== "object") {
    return false;
  }

  const quote = value as Partial<PurchaseOrderSnapshotSourceQuote>;

  if (
    typeof quote.quoteId !== "number" ||
    typeof quote.supplierId !== "number" ||
    typeof quote.versionNo !== "number"
  ) {
    return false;
  }

  if (
    quote.deliveryTerms !== null &&
    typeof quote.deliveryTerms !== "string"
  ) {
    return false;
  }

  if (
    quote.leadTimeDays !== null &&
    (typeof quote.leadTimeDays !== "number" ||
      !Number.isInteger(quote.leadTimeDays) ||
      quote.leadTimeDays < 0)
  ) {
    return false;
  }

  if (
    quote.expectedDeliveryDate !== null &&
    (typeof quote.expectedDeliveryDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(quote.expectedDeliveryDate))
  ) {
    return false;
  }

  if (!Array.isArray(quote.lines)) {
    return false;
  }

  for (const line of quote.lines) {
    if (!line || typeof line !== "object") {
      return false;
    }

    const entry = line as {
      purchaseRequisitionLineId?: unknown;
      quotedQty?: unknown;
      unitPrice?: unknown;
    };

    if (
      typeof entry.purchaseRequisitionLineId !== "number" ||
      typeof entry.quotedQty !== "string" ||
      typeof entry.unitPrice !== "string"
    ) {
      return false;
    }

    try {
      quantityToThousandths(entry.quotedQty);
      moneyToCents(entry.unitPrice);
    } catch {
      return false;
    }
  }

  return true;
}

type StoredPurchaseOrderSnapshot = Omit<
  PurchaseOrderSnapshot,
  "deliveryFee" | "discount" | "sourceQuote"
> & {
  /** Missing on snapshots written before delivery fees existed. */
  deliveryFee?: string;
  /** Missing on snapshots written before purchase discounts existed. */
  discount?: string;
  /** Missing on snapshots written before source quotes existed. */
  sourceQuote?: PurchaseOrderSnapshotSourceQuote | null;
};

function isSnapshot(value: unknown): value is StoredPurchaseOrderSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }

  const snapshot = value as Partial<StoredPurchaseOrderSnapshot>;

  if (!snapshot.supplier || typeof snapshot.supplier !== "object") {
    return false;
  }

  if (
    typeof snapshot.supplier.supplierId !== "number" ||
    typeof snapshot.supplier.supplierName !== "string"
  ) {
    return false;
  }

  if (
    snapshot.deliveryTerms !== null &&
    typeof snapshot.deliveryTerms !== "string"
  ) {
    return false;
  }

  if (snapshot.deliveryFee !== undefined) {
    if (typeof snapshot.deliveryFee !== "string") {
      return false;
    }

    try {
      moneyToCents(snapshot.deliveryFee);
    } catch {
      return false;
    }
  }

  if (snapshot.discount !== undefined) {
    if (typeof snapshot.discount !== "string") {
      return false;
    }

    try {
      moneyToCents(snapshot.discount);
    } catch {
      return false;
    }
  }

  if (
    snapshot.sourceQuote !== undefined &&
    snapshot.sourceQuote !== null &&
    !isSourceQuote(snapshot.sourceQuote)
  ) {
    return false;
  }

  return Array.isArray(snapshot.lines) && snapshot.lines.every(isSnapshotLine);
}

/**
 * Parses a stored snapshot for display. Malformed JSON or an unexpected shape
 * returns null so one bad revision cannot break the review screen. Snapshots
 * written before delivery fees, purchase discounts, or source quotes existed
 * read back with a zero amount and no source quote.
 */
export function tryParsePurchaseOrderSnapshot(
  snapshot: string,
): PurchaseOrderSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(snapshot);

    if (!isSnapshot(parsed)) {
      return null;
    }

    return {
      ...parsed,
      deliveryFee: parsed.deliveryFee ?? "0.00",
      discount: parsed.discount ?? "0.00",
      sourceQuote: parsed.sourceQuote ?? null,
    };
  } catch {
    return null;
  }
}
