"use client";

import { Button } from "@/components/ui/button";

/**
 * Gives a failed screen a way back. The database guards in `src/db/index.ts`
 * reject a query the pooler never answered instead of letting the page load
 * forever, so the user sees this panel and can retry.
 */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      role="alert"
      className="flex flex-col items-start gap-3 rounded-lg border bg-card p-4 sm:p-5"
    >
      <h2 className="text-lg font-semibold">This screen could not be loaded</h2>
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        The data did not arrive in time. No changes were saved. Try the screen
        again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
