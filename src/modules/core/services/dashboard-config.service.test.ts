import { describe, expect, it } from "vitest";

import { appRoles } from "../types/role.type";
import { DASHBOARD_BUDGET, getDashboardConfigForRole } from "./dashboard-config.service";
import { getNavigationForRole } from "./navigation.service";
import { roleCanAccessScreen } from "./role-access.service";

describe("dashboardConfigByRole", () => {
  it("defines a config within action-budget limits for all 8 roles", () => {
    expect(appRoles).toHaveLength(8);

    for (const role of appRoles) {
      const config = getDashboardConfigForRole(role);

      expect(config.primary).toBeDefined();
      expect(config.kpis.length).toBeGreaterThan(0);
      expect(config.kpis.length).toBeLessThanOrEqual(DASHBOARD_BUDGET.maxKpis);
      expect(config.panels.length).toBeLessThanOrEqual(DASHBOARD_BUDGET.maxPanels);
    }
  });

  it("only references screens and hrefs permitted for each role", () => {
    for (const role of appRoles) {
      const config = getDashboardConfigForRole(role);
      const navItems = getNavigationForRole(role).flatMap((group) => group.items);
      const navHrefByScreen = new Map(navItems.map((item) => [item.screen, item.href]));

      const allEntries = [
        config.primary,
        ...(config.secondary ? [config.secondary] : []),
        ...config.more,
        ...config.kpis.map((kpi) => ({ href: kpi.href, screen: kpi.screen })),
        ...config.panels.map((panel) => ({ href: panel.viewAllHref, screen: panel.screen })),
      ];

      for (const entry of allEntries) {
        expect(roleCanAccessScreen(role, entry.screen)).toBe(true);
        const expectedHref = navHrefByScreen.get(entry.screen);
        if (expectedHref) {
          expect(entry.href).toBe(expectedHref);
        }
      }
    }
  });

  it("marks informational panels explicitly", () => {
    const adminPanels = getDashboardConfigForRole("system_administrator").panels;
    const auditPanel = adminPanels.find((p) => p.key === "latest_audit");

    expect(auditPanel?.informational).toBe(true);
  });
});
