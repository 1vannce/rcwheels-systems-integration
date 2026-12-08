import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { buildTableHref } from "@/lib/table-params";

export type TableFilterOption = { value: string; label: string };

export type TableFilterField =
  | { kind: "search"; name: string; label: string; value?: string; placeholder?: string }
  | { kind: "date"; name: string; label: string; value?: string }
  | {
      kind: "select";
      name: string;
      label: string;
      value?: string;
      options: readonly TableFilterOption[];
      /** Label of the empty choice that clears this filter. */
      allLabel?: string;
    };

/**
 * Table filters as a plain GET form, so every filter lives in the URL and
 * works without client JavaScript. Submitting drops `page`, which sends the
 * reader back to the first page of the new result.
 */
export function TableFilterBar({
  action,
  fields,
  hidden = {},
}: {
  /** Path of the page the filters apply to. */
  action: string;
  fields: readonly TableFilterField[];
  /** Other params to keep across a submit, such as the sort order. */
  hidden?: Record<string, string | undefined>;
}) {
  const fieldNames = new Set(fields.map((field) => field.name));
  // A visible field always wins over a hidden param of the same name, so the
  // URL never carries the param twice.
  const kept = Object.fromEntries(
    Object.entries(hidden).filter(
      // `page` is always dropped so a new filter starts on page 1.
      (entry): entry is [string, string] =>
        entry[1] !== undefined && entry[0] !== "page" && !fieldNames.has(entry[0]),
    ),
  );
  // Uncontrolled inputs keep their old value when only `defaultValue` changes,
  // so remount the form whenever the URL's filter values change.
  const formKey = JSON.stringify([fields.map((field) => [field.name, field.value ?? ""]), kept]);

  return (
    <form
      key={formKey}
      method="get"
      action={action}
      role="search"
      className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3 print:hidden"
    >
      {Object.entries(kept).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {fields.map((field) => {
        const id = `filter-${field.name}`;

        return (
          <div key={field.name} className="flex min-w-36 flex-col gap-1">
            <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
              {field.label}
            </label>
            {field.kind === "select" ? (
              <select
                id={id}
                name={field.name}
                defaultValue={field.value ?? ""}
                className="field-control"
              >
                <option value="">{field.allLabel ?? "All"}</option>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                name={field.name}
                type={field.kind}
                defaultValue={field.value ?? ""}
                placeholder={field.kind === "search" ? field.placeholder : undefined}
                className="field-control"
              />
            )}
          </div>
        );
      })}

      <div className="flex gap-2">
        <button type="submit" className={buttonVariants({ size: "default" })}>
          Apply
        </button>
        <Link
          href={buildTableHref(action, kept)}
          className={buttonVariants({ variant: "outline" })}
        >
          Clear
        </Link>
      </div>
    </form>
  );
}
