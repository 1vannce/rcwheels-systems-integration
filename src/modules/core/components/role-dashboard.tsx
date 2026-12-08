import Link from "next/link";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  FilePlus2Icon,
  FileTextIcon,
  InboxIcon,
  PackageCheckIcon,
  PackageIcon,
  TruckIcon,
  type LucideIcon,
} from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge, UrgentBadge } from "@/components/ui/status-badge";
import { cn } from "cn";

import type {
  DashboardAccent,
  DashboardIconName,
  DashboardOverview,
} from "../types/dashboard.type";
import { ActionPanel } from "./action-panel";
import { DashActions } from "./dash-actions";

const dashboardIcons: Record<DashboardIconName, LucideIcon> = {
  "clipboard-list": ClipboardListIcon,
  clock: ClockIcon,
  truck: TruckIcon,
  "check-circle": CheckCircle2Icon,
  "alert-triangle": AlertTriangleIcon,
  inbox: InboxIcon,
  package: PackageIcon,
  "package-check": PackageCheckIcon,
  "clipboard-check": ClipboardCheckIcon,
  "file-text": FileTextIcon,
  "file-plus": FilePlus2Icon,
};

const kpiAccentClasses: Record<DashboardAccent, string> = {
  neutral: "before:bg-foreground",
  waiting: "before:bg-amber-500",
  review: "before:bg-violet-600",
  done: "before:bg-emerald-600",
  signal: "before:bg-signal",
};

export function RoleDashboard({
  fullName,
  overview,
}: {
  fullName: string;
  overview: DashboardOverview;
}) {
  const firstName = fullName.trim().split(/\s+/)[0] || fullName;

  return (
    <div className="flex flex-col gap-6">
      {/* 1) Role heading + welcome subtitle + header actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">{overview.heading}</h1>
          <p className="text-sm text-muted-foreground">
            Welcome back, {firstName}. Here is what needs attention today.
          </p>
        </div>

        <DashActions
          primary={overview.primary}
          secondary={overview.secondary}
          more={overview.more}
        />
      </div>

      {/* 2) KPI cards (at most 4) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.kpis.slice(0, 4).map((kpi) => {
          const Icon = dashboardIcons[kpi.icon];

          return (
            <Link
              key={kpi.key}
              href={kpi.href}
              className={cn(
                "group relative flex flex-col justify-between gap-3 overflow-hidden rounded-lg border bg-card p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                "before:absolute before:inset-y-0 before:left-0 before:w-[3px]",
                kpiAccentClasses[kpi.accent],
              )}
            >
              <div className="flex items-start justify-between gap-2 pl-1">
                <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {kpi.label}
                </span>
                <Icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                />
              </div>
              <span className="pl-1 text-2xl font-bold tracking-tight tabular-nums">
                {kpi.value}
              </span>
            </Link>
          );
        })}
      </div>

      {/* 3) Two action panels side by side (stacked on mobile) */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {overview.panels.slice(0, 2).map((panel) => (
          <ActionPanel
            key={panel.key}
            title={panel.title}
            count={panel.count}
            viewAll={panel.viewAllHref}
            rows={panel.rows}
            empty={panel.emptyMessage}
            limit={panel.limit}
            informational={panel.informational}
          />
        ))}
      </div>

      {/* 4) At most one main table, only when it does not repeat the panels */}
      {overview.mainTable && (
        <section className="overflow-hidden rounded-lg border bg-card">
          <div className="flex items-center justify-between gap-4 border-b px-4 py-3">
            <h2 className="text-base font-semibold">{overview.mainTable.title}</h2>
            <Link
              href={overview.mainTable.viewAllHref}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              View all
              <ArrowRightIcon aria-hidden="true" className="size-3.5" />
            </Link>
          </div>

          {overview.mainTable.rows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title={overview.mainTable.title}
                description={overview.mainTable.emptyMessage}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2.5">{overview.mainTable.columns.code}</th>
                    <th className="px-4 py-2.5">{overview.mainTable.columns.summary}</th>
                    <th className="px-4 py-2.5">{overview.mainTable.columns.urgencyOrType}</th>
                    <th className="px-4 py-2.5">{overview.mainTable.columns.status}</th>
                    <th className="px-4 py-2.5 text-right">{overview.mainTable.columns.date}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {overview.mainTable.rows.map((row) => (
                    <tr key={row.key} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium whitespace-nowrap tabular-nums">
                        <Link
                          href={row.href}
                          className="underline decoration-border underline-offset-4 hover:decoration-foreground"
                        >
                          {row.code}
                        </Link>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <div className="truncate font-medium">{row.summary}</div>
                        {row.subtext && (
                          <div className="truncate text-xs text-muted-foreground">
                            {row.subtext}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.isUrgent ? (
                          <UrgentBadge />
                        ) : (
                          <span className="inline-flex items-center rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                            {row.badgeLabel ?? "Normal"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge tone={row.statusTone}>{row.statusLabel}</StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                        {row.dateText}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
