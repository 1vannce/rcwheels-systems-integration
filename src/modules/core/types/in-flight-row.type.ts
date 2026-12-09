import type { AppRole } from "./role.type";

/** The stage a request is in, in the order the in-flight screen shows. */
export const inFlightStages = [
  "approval",
  "stock",
  "purchasing",
  "receiving",
  "delivery",
  "resolution",
  "done",
] as const;

export type InFlightStage = (typeof inFlightStages)[number];

export const inFlightStageLabels: Record<InFlightStage, string> = {
  approval: "Approval",
  stock: "Stock",
  purchasing: "Purchasing",
  receiving: "Receiving",
  delivery: "Delivery",
  resolution: "Resolution",
  done: "Done",
};

/** The purchase request or purchase order shown in one pipeline cell. */
export type InFlightPurchaseRef = {
  id: number;
  reference: string;
  statusLabel: string;
  statusTone: "waiting" | "active" | "review" | "done" | "closed";
};

/**
 * One request in the in-flight stage matrix. Built already filtered for the
 * viewer; every column is derived from existing records, never stored.
 */
export type InFlightRow = {
  key: string;
  requisitionId: number;
  rfNumber: string;
  isUrgent: boolean;
  requesterName: string;
  submittedAt: Date;
  daysOpen: number;
  approvalStatus: string;
  approverName: string | null;
  stockSummary: string;
  purchaseRequisition: InFlightPurchaseRef | null;
  purchaseOrder: InFlightPurchaseRef | null;
  receivingSummary: string;
  deliverySummary: string;
  acknowledgementReceipt: "Signed" | "Pending" | "Not prepared";
  resolutionSummary: string;
  stage: InFlightStage;
  stageLabel: string;
  currentOwnerRole: AppRole | null;
  nextAction: string;
  daysInStage: number;
  /** The request page, its read-only print sheet, or null when unreadable. */
  href: string | null;
};
