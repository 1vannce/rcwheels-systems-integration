"use client";

import { useState } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";

import type { SupplierEvaluationDto } from "../types/purchasing.dto";
import { SupplierForm } from "./supplier-form";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

function formatQty(value: string): string {
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.replace(/0+$/, "");

  return trimmed.length > 0 ? `${whole}.${trimmed}` : whole;
}

function formatDate(value: Date | null): string {
  return value ? dateFormat.format(new Date(value)) : "—";
}

function acceptanceBadge(rate: number | null): { tone: StatusTone; label: string } {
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

/**
 * Supplier list paired with order, receiving, acceptance-rate, and SDR
 * evaluation metrics. Purchasing Staff can edit any supplier inline.
 */
export function SupplierDirectory({
  suppliers,
  canManage,
}: {
  suppliers: SupplierEvaluationDto[];
  canManage: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "deliveries" | "discrepancies">("all");
  const [editingId, setEditingId] = useState<number | null>(null);

  if (suppliers.length === 0) {
    return (
      <EmptyState
        title="No suppliers yet"
        description={
          canManage
            ? "Add your first supplier below before preparing a purchase order."
            : "No supplier records have been added yet."
        }
      />
    );
  }

  const withDeliveriesCount = suppliers.filter((s) => s.receiptCount > 0).length;
  const withOpenIssuesCount = suppliers.filter((s) => s.openDiscrepancyCount > 0).length;
  const activeOrdersTotal = suppliers.reduce((sum, s) => sum + s.openOrderCount, 0);

  const filtered = suppliers.filter((supplier) => {
    if (filter === "deliveries" && supplier.receiptCount === 0) {
      return false;
    }

    if (filter === "discrepancies" && supplier.discrepancyCount === 0) {
      return false;
    }

    if (!search.trim()) {
      return true;
    }

    const q = search.trim().toLowerCase();

    return (
      supplier.supplierName.toLowerCase().includes(q) ||
      (supplier.contactPerson ?? "").toLowerCase().includes(q) ||
      (supplier.contactDetails ?? "").toLowerCase().includes(q) ||
      (supplier.address ?? "").toLowerCase().includes(q)
    );
  });

  const editingSupplier =
    editingId === null
      ? undefined
      : suppliers.find((supplier) => supplier.supplierId === editingId);

  return (
    <div className="flex flex-col gap-4">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total suppliers</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{suppliers.length}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Open PO commitments</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{activeOrdersTotal}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Suppliers with receipts</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{withDeliveriesCount}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Open discrepancy alerts</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{withOpenIssuesCount}</p>
        </div>
      </section>

      {canManage && editingSupplier && (
        <SupplierForm
          key={editingSupplier.supplierId}
          supplier={editingSupplier}
          onCancel={() => setEditingId(null)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            aria-hidden="true"
            className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            placeholder="Search supplier, contact, or address"
            aria-label="Search suppliers"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={filter === "all" ? "default" : "outline"}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All <span className="tabular-nums opacity-75">{suppliers.length}</span>
          </Button>
          <Button
            size="sm"
            variant={filter === "deliveries" ? "default" : "outline"}
            aria-pressed={filter === "deliveries"}
            onClick={() => setFilter("deliveries")}
          >
            With receipts <span className="tabular-nums opacity-75">{withDeliveriesCount}</span>
          </Button>
          <Button
            size="sm"
            variant={filter === "discrepancies" ? "default" : "outline"}
            aria-pressed={filter === "discrepancies"}
            onClick={() => setFilter("discrepancies")}
          >
            With SDRs{" "}
            <span className="tabular-nums opacity-75">
              {suppliers.filter((s) => s.discrepancyCount > 0).length}
            </span>
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="data-table">
          <thead>
            <tr>
              <th className="p-3 font-medium">Supplier</th>
              <th className="p-3 font-medium">Contact &amp; address</th>
              <th className="p-3 text-right font-medium">Purchase orders</th>
              <th className="p-3 text-right font-medium">Committed value</th>
              <th className="p-3 font-medium">Receiving evaluation</th>
              <th className="p-3 font-medium">Discrepancies (SDR)</th>
              {canManage && <th className="p-3 text-right font-medium">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="p-8 text-center text-sm text-muted-foreground"
                >
                  No suppliers match your current search or filter.
                </td>
              </tr>
            ) : (
              filtered.map((supplier) => {
                const badge = acceptanceBadge(supplier.acceptanceRatePercent);

                return (
                  <tr key={supplier.supplierId} className="align-top hover:bg-muted/40">
                    <td className="p-3">
                      <p className="font-medium text-foreground">{supplier.supplierName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Last ordered: {formatDate(supplier.lastOrderedAt)}
                      </p>
                    </td>
                    <td className="p-3 text-sm">
                      <p className="font-medium">
                        {supplier.contactPerson ?? (
                          <span className="text-muted-foreground">No contact person</span>
                        )}
                      </p>
                      {supplier.contactDetails && (
                        <p className="text-xs text-muted-foreground">{supplier.contactDetails}</p>
                      )}
                      {supplier.address && (
                        <p className="text-xs text-muted-foreground">{supplier.address}</p>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      <p className="font-medium">{supplier.totalOrderCount} total</p>
                      <p className="text-xs text-muted-foreground">
                        {supplier.openOrderCount} open · {supplier.closedOrderCount} closed ·{" "}
                        {supplier.cancelledOrderCount} cancelled
                      </p>
                    </td>
                    <td className="p-3 text-right font-medium tabular-nums">
                      {supplier.totalCommittedValue}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                        {supplier.receiptCount > 0 && (
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {supplier.receiptCount} receipt
                            {supplier.receiptCount === 1 ? "" : "s"} ·{" "}
                            {formatQty(supplier.acceptedQty)} / {formatQty(supplier.deliveredQty)}{" "}
                            accepted
                            {supplier.rejectedQty !== "0.000" &&
                              supplier.rejectedQty !== "0" &&
                              ` (${formatQty(supplier.rejectedQty)} rejected)`}
                          </p>
                        )}
                        {supplier.lastReceivedAt && (
                          <p className="text-xs text-muted-foreground">
                            Last receipt: {formatDate(supplier.lastReceivedAt)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      {supplier.discrepancyCount === 0 ? (
                        <StatusBadge tone="done">0 reports</StatusBadge>
                      ) : supplier.openDiscrepancyCount > 0 ? (
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge tone="waiting">
                            {supplier.openDiscrepancyCount} unresolved
                          </StatusBadge>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {supplier.discrepancyCount} total SDR
                            {supplier.discrepancyCount === 1 ? "" : "s"}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge tone="closed">
                            {supplier.discrepancyCount} resolved
                          </StatusBadge>
                        </div>
                      )}
                    </td>
                    {canManage && (
                      <td className="p-3 text-right">
                        <Button
                          size="sm"
                          variant={editingId === supplier.supplierId ? "default" : "outline"}
                          onClick={() =>
                            setEditingId((current) =>
                              current === supplier.supplierId ? null : supplier.supplierId,
                            )
                          }
                        >
                          {editingId === supplier.supplierId ? "Editing" : "Edit"}
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
