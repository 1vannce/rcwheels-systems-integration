"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  FilePlus2Icon,
  FileTextIcon,
  InboxIcon,
  MoreHorizontalIcon,
  PackageCheckIcon,
  PackageIcon,
  TruckIcon,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import type { DashboardHeaderLink, DashboardIconName } from "../types/dashboard.type";

const actionIcons: Record<DashboardIconName, LucideIcon> = {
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

/**
 * Dashboard header action bar enforcing the action budget:
 * at most 1 primary button, 1 secondary button, and an accessible "More" menu.
 */
export function DashActions({
  primary,
  secondary,
  more = [],
}: {
  primary: DashboardHeaderLink;
  secondary?: DashboardHeaderLink;
  more?: DashboardHeaderLink[];
}) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const PrimaryIcon = primary.icon ? actionIcons[primary.icon] : null;
  const SecondaryIcon = secondary?.icon ? actionIcons[secondary.icon] : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button nativeButton={false} render={<Link href={primary.href} />}>
        {PrimaryIcon && <PrimaryIcon aria-hidden="true" data-icon="inline-start" />}
        {primary.label}
      </Button>

      {secondary && (
        <Button variant="outline" nativeButton={false} render={<Link href={secondary.href} />}>
          {SecondaryIcon && <SecondaryIcon aria-hidden="true" data-icon="inline-start" />}
          {secondary.label}
        </Button>
      )}

      {more.length > 0 && (
        <div ref={containerRef} className="relative">
          <Button
            ref={triggerRef}
            type="button"
            variant="outline"
            size="icon"
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            <MoreHorizontalIcon aria-hidden="true" />
          </Button>

          {open && (
            <div
              role="menu"
              aria-label="More actions"
              className="absolute right-0 z-30 mt-1.5 min-w-52 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
            >
              {more.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center rounded-sm px-2.5 py-1.5 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
