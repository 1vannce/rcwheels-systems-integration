import type { StatusTone } from "@/components/ui/status-badge";

/** Shared acceptance-rate label and tone for supplier evaluations. */
export function acceptanceBadge(rate: number | null): {
  tone: StatusTone;
  label: string;
} {
  if (rate === null) {
    return { tone: "closed", label: "No deliveries yet" };
  }

  if (rate >= 95) {
    return { tone: "done", label: `${rate}% accepted` };
  }

  if (rate >= 80) {
    return { tone: "waiting", label: `${rate}% accepted` };
  }

  return { tone: "stopped", label: `${rate}% accepted` };
}
