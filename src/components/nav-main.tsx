"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ActivityIcon,
  BadgeCheckIcon,
  BellIcon,
  Building2Icon,
  CheckCheckIcon,
  CircleAlertIcon,
  CircleCheckBigIcon,
  CircleDotIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  FilePlusIcon,
  FilesIcon,
  FileTextIcon,
  FileWarningIcon,
  FileXIcon,
  FolderOpenIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  OctagonAlertIcon,
  PackageCheckIcon,
  PackageIcon,
  ReceiptIcon,
  RouteIcon,
  ScanLineIcon,
  SignatureIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
  TruckIcon,
  Undo2Icon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { findActiveNavigationItem } from "@/components/navigation";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { AppScreen, NavigationGroup } from "@/modules/core";

const screenIcons: Partial<Record<AppScreen, LucideIcon>> = {
  dashboard: LayoutDashboardIcon,
  notifications: BellIcon,
  "shared-forms-register": FilesIcon,
  "shared-exceptions": OctagonAlertIcon,
  "shared-requisitions-in-flight": ActivityIcon,
  "requisition-new-rf": FilePlusIcon,
  "requisition-my-requests": ClipboardListIcon,
  "requisition-approval-queue": CheckCheckIcon,
  "requisition-rejected-reviews": FileXIcon,
  "requisition-all": FolderOpenIcon,
  "requisition-completed": CircleCheckBigIcon,
  "inventory-item-list": PackageIcon,
  "inventory-issue-queue": ListChecksIcon,
  "inventory-ar-preparation": ClipboardCheckIcon,
  "inventory-delivery-gate": BadgeCheckIcon,
  "inventory-dispatch": TruckIcon,
  "inventory-adjustments": SlidersHorizontalIcon,
  "inventory-sales-deductions": ReceiptIcon,
  "inventory-low-stock-review": TriangleAlertIcon,
  "purchasing-supplier-list": Building2Icon,
  "purchasing-pr-queue": InboxIcon,
  "purchasing-po-editor": FileTextIcon,
  "purchasing-accounting-review": BadgeCheckIcon,
  "purchasing-open-po-follow-up": ClockIcon,
  "delivery-receiving-queue": PackageCheckIcon,
  "delivery-receipt-inspection": ScanLineIcon,
  "delivery-sdr": CircleAlertIcon,
  "delivery-internal-delivery-queue": RouteIcon,
  "delivery-acceptance-and-ar-signing": SignatureIcon,
  "delivery-rdr": FileWarningIcon,
  "delivery-return-inspection": Undo2Icon,
  "admin-users": UsersIcon,
};

export function NavMain({ groups }: { groups: NavigationGroup[] }) {
  const pathname = usePathname();
  const activeItem = findActiveNavigationItem(groups, pathname);

  return (
    <>
      {groups.map((group) => (
        <SidebarGroup key={group.title}>
          <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
          <SidebarMenu>
            {group.items.map((item) => {
              const isCurrent = activeItem?.screen === item.screen;
              const Icon = screenIcons[item.screen] ?? CircleDotIcon;

              return (
                <SidebarMenuItem key={item.screen}>
                  <SidebarMenuButton
                    isActive={isCurrent}
                    className="text-[0.8125rem] data-active:font-semibold data-active:shadow-[inset_3px_0_0_var(--sidebar-primary)]"
                    tooltip={item.label}
                    render={
                      <Link
                        href={item.href}
                        aria-current={isCurrent ? "page" : undefined}
                      />
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                  {!item.isBuilt && (
                    <SidebarMenuBadge className="font-normal text-sidebar-foreground/50 group-data-[collapsible=icon]:hidden">
                      Later
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}
