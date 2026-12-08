import { cn } from "cn";

import { EmptyState } from "@/components/ui/empty-state";

export type DataTableColumn<Row> = {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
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
  footer?: React.ReactNode;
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
                className={cn("px-3 py-2", alignClasses[column.align ?? "left"])}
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
        {footer != null && footer !== false ? <tfoot className="border-t">{footer}</tfoot> : null}
      </table>
    </div>
  );
}
