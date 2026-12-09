import { describe, expect, it } from "vitest";

import { appRoles, appScreens } from "../types/role.type";
import { getVisibleScreensForRole, roleCanAccessScreen } from "./role-access.service";

describe("role access service", () => {
  it("returns screens for every known role", () => {
    for (const role of appRoles) {
      expect(getVisibleScreensForRole(role).length).toBeGreaterThan(0);
    }
  });

  it("lets every role open the dashboard and notifications", () => {
    for (const role of appRoles) {
      expect(roleCanAccessScreen(role, "dashboard")).toBe(true);
      expect(roleCanAccessScreen(role, "notifications")).toBe(true);
    }
  });

  it("restricts requesters from inventory screens", () => {
    expect(roleCanAccessScreen("requester", "inventory-item-list")).toBe(false);
    expect(roleCanAccessScreen("requester", "requisition-new-rf")).toBe(true);
  });

  it("keeps accounting focused on accounting review", () => {
    expect(roleCanAccessScreen("accounting_associate", "purchasing-accounting-review")).toBe(
      true,
    );
    expect(roleCanAccessScreen("accounting_associate", "purchasing-po-editor")).toBe(false);
  });

  it("lets the approver resolve RDRs but not sign ARs", () => {
    expect(roleCanAccessScreen("requisition_approver", "delivery-rdr")).toBe(true);
    expect(
      roleCanAccessScreen("requisition_approver", "delivery-acceptance-and-ar-signing"),
    ).toBe(false);
  });

  it("lets purchasing agree supplier discrepancies but not delivery operations", () => {
    expect(roleCanAccessScreen("purchasing_staff", "delivery-sdr")).toBe(true);
    expect(roleCanAccessScreen("delivery_operations", "delivery-sdr")).toBe(false);
  });
    
  it("reserves the admin users screen for the system administrator", () => {
    expect(roleCanAccessScreen("system_administrator", "admin-users")).toBe(true);

    for (const role of appRoles.filter((candidate) => candidate !== "system_administrator")) {
      expect(roleCanAccessScreen(role, "admin-users")).toBe(false);
    }
  });

  it("gives the Inventory Manager the delivery gate and withholds it from the Custodian (BR-RQ-10)", () => {
    expect(roleCanAccessScreen("inventory_manager", "inventory-delivery-gate")).toBe(true);
    expect(roleCanAccessScreen("inventory_custodian", "inventory-delivery-gate")).toBe(false);
    expect(roleCanAccessScreen("inventory_custodian", "inventory-ar-preparation")).toBe(true);
    expect(roleCanAccessScreen("inventory_manager", "inventory-dispatch")).toBe(false);
  });

  it("gives system administrator all screens", () => {
    const adminScreens = getVisibleScreensForRole("system_administrator");

    expect(adminScreens).toHaveLength(appScreens.length);

    for (const screen of appScreens) {
      expect(roleCanAccessScreen("system_administrator", screen)).toBe(true);
    }
  });
});
