import { describe, expect, it } from "vitest";

import { appRoles } from "../types/role.type";
import { findScreenByPath, getNavigationForRole } from "./navigation.service";
import { roleCanAccessScreen } from "./role-access.service";

describe("navigation service", () => {
  it("shows each role only the screens it may use", () => {
    for (const role of appRoles) {
      const items = getNavigationForRole(role).flatMap((group) => group.items);

      expect(items.length).toBeGreaterThan(0);

      for (const item of items) {
        expect(roleCanAccessScreen(role, item.screen)).toBe(true);
      }
    }
  });

  it("hides whole modules from roles that have no screen in them", () => {
    const requesterGroups = getNavigationForRole("requester").map(
      (group) => group.title,
    );

    expect(requesterGroups).toEqual(["Shared", "Requisition", "Delivery"]);

    const accountingLinks = getNavigationForRole("accounting_associate")
      .flatMap((group) => group.items)
      .map((item) => item.href);

    expect(accountingLinks).toContain("/purchasing/accounting-review");
    expect(accountingLinks).not.toContain("/purchasing/orders");
    expect(accountingLinks).not.toContain("/inventory/items");
  });

  it("gives every menu link its own path", () => {
    const hrefs = getNavigationForRole("system_administrator")
      .flatMap((group) => group.items)
      .map((item) => item.href);

    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("finds a screen by its path", () => {
    expect(findScreenByPath("/purchasing/suppliers")).toEqual({
      screen: "purchasing-supplier-list",
      label: "Suppliers",
    });
    expect(findScreenByPath("/unknown")).toBeNull();
  });

  it("marks the new requester pages as available", () => {
    const requesterLinks = getNavigationForRole("requester").flatMap(
      (group) => group.items,
    );

    expect(
      requesterLinks.find((item) => item.href === "/requisitions/new")?.isBuilt,
    ).toBe(true);
    expect(
      requesterLinks.find((item) => item.href === "/requisitions/my-requests")
        ?.isBuilt,
    ).toBe(true);
  });

  it("marks the supplier discrepancy screen as available", () => {
    const purchasingLinks = getNavigationForRole("purchasing_staff").flatMap(
      (group) => group.items,
    );
    const custodianLinks = getNavigationForRole("inventory_custodian").flatMap(
      (group) => group.items,
    );

    expect(
      purchasingLinks.find((item) => item.href === "/delivery/sdr")?.isBuilt,
    ).toBe(true);
    expect(
      custodianLinks.find((item) => item.href === "/delivery/sdr")?.isBuilt,
    ).toBe(true);
  });

  it("marks the built purchasing screens as available", () => {
    const purchasingLinks = getNavigationForRole("purchasing_staff").flatMap(
      (group) => group.items,
    );
    const accountingLinks = getNavigationForRole("accounting_associate").flatMap(
      (group) => group.items,
    );

    expect(
      purchasingLinks.find((item) => item.href === "/purchasing/requisitions")
        ?.isBuilt,
    ).toBe(true);
    expect(
      purchasingLinks.find((item) => item.href === "/purchasing/orders")?.isBuilt,
    ).toBe(true);
    expect(
      purchasingLinks.find((item) => item.href === "/purchasing/suppliers")
        ?.isBuilt,
    ).toBe(true);
    expect(
      accountingLinks.find(
        (item) => item.href === "/purchasing/accounting-review",
      )?.isBuilt,
    ).toBe(true);
    expect(
      accountingLinks.find((item) => item.href === "/purchasing/open-orders")
        ?.isBuilt,
    ).toBe(true);
  });

  it("exposes the built Delivery gate page to the Inventory Manager", () => {
    const managerLinks = getNavigationForRole("inventory_manager").flatMap(
      (group) => group.items,
    );

    expect(managerLinks.find((item) => item.href === "/inventory/delivery-gate")?.isBuilt).toBe(
      true,
    );
  });

  it("lists the admin Users route but leaves it unbuilt", () => {
    const adminItems = getNavigationForRole("system_administrator").flatMap(
      (group) => group.items,
    );

    expect(adminItems).toContainEqual({
      screen: "admin-users",
      label: "Users",
      href: "/admin/users",
      activePathPrefixes: undefined,
      isBuilt: false,
    });
    expect(findScreenByPath("/admin/users")).toEqual({
      screen: "admin-users",
      label: "Users",
    });
  });
});
