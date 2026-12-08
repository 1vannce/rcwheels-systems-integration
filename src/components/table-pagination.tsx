import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

/**
 * Previous and next links under a table. The page builds each link, so the
 * current filters and sort stay in the URL.
 */
export function TablePagination({
  page,
  pageSize,
  total,
  hrefForPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefForPage: (page: number) => string;
}) {
  // Same clamping as `paginateRows`, so the links and the rows agree.
  const size = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page)), pageCount);
  const first = total === 0 ? 0 : (current - 1) * size + 1;
  const last = Math.min(current * size, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 text-sm text-muted-foreground print:hidden"
    >
      <p>{total === 0 ? "No rows" : `Showing ${first}–${last} of ${total}`}</p>
      <div className="flex items-center gap-2">
        {current > 1 ? (
          <Link
            href={hrefForPage(current - 1)}
            rel="prev"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Previous
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "pointer-events-none opacity-50",
            })}
          >
            Previous
          </span>
        )}
        <span className="tabular-nums">
          Page {current} of {pageCount}
        </span>
        {current < pageCount ? (
          <Link
            href={hrefForPage(current + 1)}
            rel="next"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Next
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "pointer-events-none opacity-50",
            })}
          >
            Next
          </span>
        )}
      </div>
    </nav>
  );
}
