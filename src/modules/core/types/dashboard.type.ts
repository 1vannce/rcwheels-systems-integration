import type { StatusTone } from "@/components/ui/status-badge";

import type { AppScreen } from "./role.type";

export type DashboardIconName =
  | "clipboard-list"
  | "clock"
  | "truck"
  | "check-circle"
  | "alert-triangle"
  | "inbox"
  | "package"
  | "package-check"
  | "clipboard-check"
  | "file-text"
  | "file-plus";

export type DashboardAccent = "neutral" | "waiting" | "review" | "done" | "signal";

export type DashboardHeaderLink = {
  label: string;
  href: string;
  screen: Exclude<AppScreen, "login">;
  icon?: DashboardIconName;
};

export type DashboardKpiConfig = {
  key: string;
  label: string;
  href: string;
  screen: Exclude<AppScreen, "login">;
  icon: DashboardIconName;
  accent: DashboardAccent;
};

export type DashboardKpi = DashboardKpiConfig & {
  value: number;
};

export type ActionPanelRow = {
  key: string;
  reference: string;
  href: string;
  title: string;
  meta: string;
  actionLabel: string;
  actionHref?: string;
  statusLabel?: string;
  statusTone?: StatusTone;
  isUrgent?: boolean;
};

export type ActionPanelConfig = {
  key: string;
  title: string;
  viewAllHref: string;
  screen: Exclude<AppScreen, "login">;
  emptyMessage: string;
  informational?: boolean;
  limit?: number;
};

export type ActionPanelData = ActionPanelConfig & {
  count: number;
  rows: ActionPanelRow[];
};

export type DashboardTableRow = {
  key: string;
  code: string;
  href: string;
  summary: string;
  subtext?: string;
  isUrgent?: boolean;
  badgeLabel?: string;
  statusLabel: string;
  statusTone: StatusTone;
  dateText: string;
};

export type DashboardMainTable = {
  title: string;
  viewAllHref: string;
  columns: {
    code: string;
    summary: string;
    urgencyOrType: string;
    status: string;
    date: string;
  };
  rows: DashboardTableRow[];
  emptyMessage: string;
};

export type RoleDashboardConfig = {
  heading: string;
  primary: DashboardHeaderLink;
  secondary?: DashboardHeaderLink;
  more: DashboardHeaderLink[];
  kpis: DashboardKpiConfig[];
  panels: ActionPanelConfig[];
};

export type DashboardOverview = {
  heading: string;
  primary: DashboardHeaderLink;
  secondary?: DashboardHeaderLink;
  more: DashboardHeaderLink[];
  kpis: DashboardKpi[];
  panels: ActionPanelData[];
  mainTable?: DashboardMainTable;
};
