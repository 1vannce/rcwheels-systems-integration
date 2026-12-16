import type { ReactNode } from "react";

import { brand } from "@/lib/brand";

type DocumentStatus = {
  label: string;
  /** done: completed; pending: still in progress; closed: cancelled or rejected. */
  tone: "done" | "pending" | "closed";
};

const statusClasses: Record<DocumentStatus["tone"], string> = {
  done: "rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-800",
  pending:
    "rounded-full border border-amber-600/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800",
  closed:
    "rounded-full border border-zinc-500/30 bg-zinc-500/10 px-2.5 py-1 text-xs font-medium text-zinc-700",
};

/**
 * The common A4 sheet frame: brand, document title, reference line, optional
 * status pill, and the form body. Every printable form uses it so the printed
 * documents share one layout (FORMS_ACCESS plan section 5.5).
 */
export function DocumentSheet({
  title,
  meta,
  status,
  children,
}: {
  title: string;
  meta: ReactNode;
  status?: DocumentStatus;
  children: ReactNode;
}) {
  return (
    <article className="print-document @container mx-auto w-full max-w-4xl rounded-lg border bg-card p-6 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {brand.name}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">{meta}</p>
        </div>
        {status && <span className={statusClasses[status.tone]}>{status.label}</span>}
      </header>
      {children}
    </article>
  );
}

/** A labelled block inside a document sheet. */
export function DocumentSheetSection({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-b py-4 ${className}`}>
      {title && (
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** One signature block: a label, a written name, and a signature line. */
export function DocumentSignature({
  label,
  name,
  detail,
}: {
  label: string;
  name: string;
  detail?: string;
}) {
  return (
    <div>
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </h2>
      <p className="mt-8 border-t pt-1 text-sm font-medium">{name || "\u00a0"}</p>
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
    </div>
  );
}
