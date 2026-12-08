"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusBadge, UrgentBadge } from "@/components/ui/status-badge";
import { cn } from "cn";

import type { ActionPanelRow } from "../types/dashboard.type";

/**
 * Compact action panel for the dashboard action budget:
 * header (title, count pill, View all), up to `limit` clickable rows with
 * right-aligned action buttons, "+N more" footer, and single-sentence empty state.
 */
export function ActionPanel({
  title,
  count,
  viewAll,
  rows,
  empty,
  limit = 5,
  informational = false,
}: {
  title: string;
  count: number;
  viewAll: string;
  rows: ActionPanelRow[];
  empty: string;
  limit?: number;
  informational?: boolean;
}) {
  const visibleRows = rows.slice(0, limit);
  const remainingCount = Math.max(0, count - visibleRows.length);
  const useRedPill = count > 0 && !informational;

  return (
    <section className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-base font-semibold">{title}</h2>
          <span
            className={cn(
              "inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              useRedPill ? "bg-signal text-white" : "bg-muted text-muted-foreground",
            )}
          >
            {count}
          </span>
        </div>
        <Link
          href={viewAll}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all
          <ArrowRightIcon aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {visibleRows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">
          {visibleRows.map((row) => (
            <li
              key={row.key}
              className="relative flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={row.href}
                    className="text-sm font-medium underline decoration-border underline-offset-4 after:absolute after:inset-0 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {row.reference}
                  </Link>
                  {row.isUrgent && <UrgentBadge />}
                  {row.statusLabel && row.statusTone && (
                    <StatusBadge tone={row.statusTone}>{row.statusLabel}</StatusBadge>
                  )}
                </div>
                <p className="truncate text-sm font-medium">{row.title}</p>
                <p className="truncate text-xs text-muted-foreground">{row.meta}</p>
              </div>

              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                className="relative z-10 shrink-0"
                onClick={(event) => event.stopPropagation()}
                render={<Link href={row.actionHref ?? row.href} />}
              >
                {row.actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {remainingCount > 0 && (
        <div className="border-t bg-muted/20 px-4 py-2 text-xs">
          <Link
            href={viewAll}
            className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            +{remainingCount} more
          </Link>
        </div>
      )}
    </section>
  );
}
