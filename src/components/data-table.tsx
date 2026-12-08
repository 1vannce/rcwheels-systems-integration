import { cn } from "cn";
import { isValidElement } from "react";

import { EmptyState } from "@/components/ui/empty-state";

export type DataTableColumn<Row> = {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  align?: "left" | "right" | "center";
  /** Classes for body cells. */
  className?: string;
  /** Classes for the header cell, such as a width that must match the body. */
  headerClassName?: string;
};

const alignClasses = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
} as const;

/**
 * The shared read-only table: one header row, one row per record, and an
 * optional footer. Links live in cells, so the table needs no client code.
 */
export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  empty,
  caption,
  getRowClassName,
  footer,
}: {
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  /** Shown instead of the table when there are no rows; a string becomes an empty state. */
  empty: React.ReactNode;
  /** Read by screen readers; visually hidden. */
  caption?: string;
  getRowClassName?: (row: Row) => string | undefined;
  /** One or more <tr> elements; anything else is ignored. */
  footer?: React.ReactElement | null | false;
}) {
  if (rows.length === 0) {
    return typeof empty === "string" ? <EmptyState title={empty} /> : empty;
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="data-table">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "px-3 py-2",
                  alignClasses[column.align ?? "left"],
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={getRowKey(row)} className={getRowClassName?.(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    "px-3 py-2",
                    alignClasses[column.align ?? "left"],
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {isValidElement(footer) ? <tfoot className="border-t">{footer}</tfoot> : null}
      </table>
    </div>
  );
}
