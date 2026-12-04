"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";

import { FormMessage } from "@/components/ui/form-message";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult, Attachment, AttachmentTargetKind } from "@/modules/core";
import { uploadAttachmentAction } from "@/modules/core/actions/attachment.actions";

const DEFAULT_DOCUMENT_TYPES = [
  "Delivery receipt",
  "Supplier invoice",
  "Damage photo",
  "Purchase order",
  "Acknowledgement receipt",
  "Supporting document",
] as const;

const dateTimeFormatter = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatAttachmentName(fileUri: string): string {
  const segment = fileUri.split("/").pop() ?? fileUri;
  return segment.replace(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i,
    "",
  );
}

/** Shared attachment list and upload form for POs, receipts, SDRs, RDRs, and ARs. */
export function DocumentAttachments({
  attachments,
  targetKind,
  targetId,
  returnPath,
  canUpload,
  title = "Attachments",
  documentTypeOptions = DEFAULT_DOCUMENT_TYPES,
}: {
  attachments: Attachment[];
  targetKind: AttachmentTargetKind;
  targetId: number;
  returnPath: string;
  canUpload: boolean;
  title?: string;
  documentTypeOptions?: readonly string[];
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    uploadAttachmentAction,
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typeSelectId = useId();
  const fileInputId = useId();

  useEffect(() => {
    if (!state?.ok) return;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    router.refresh();
  }, [state, router]);

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <span className="text-xs text-muted-foreground">
          {attachments.length === 0
            ? "No files attached"
            : `${attachments.length} ${attachments.length === 1 ? "file" : "files"}`}
        </span>
      </div>

      {attachments.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {attachments.map((attachment) => (
            <li
              key={attachment.attachmentId}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {attachment.documentType}
                  </span>
                  <a
                    href={`/api/attachments/${attachment.attachmentId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {formatAttachmentName(attachment.fileUri)}
                  </a>
                </div>
                <p className="text-xs text-muted-foreground">
                  Uploaded by {attachment.uploadedByName} on{" "}
                  {dateTimeFormatter.format(new Date(attachment.uploadedAt))}
                </p>
              </div>
              <a
                href={`/api/attachments/${attachment.attachmentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Open
              </a>
            </li>
          ))}
        </ul>
      )}

      {canUpload && (
        <form action={formAction} className="space-y-3 border-t pt-3">
          <input type="hidden" name="targetKind" value={targetKind} />
          <input type="hidden" name="targetId" value={targetId} />
          <input type="hidden" name="returnPath" value={returnPath} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={typeSelectId}>Document type</Label>
              <select
                id={typeSelectId}
                name="documentType"
                defaultValue={documentTypeOptions[0]}
                className="field-control h-8 w-full"
                required
              >
                {documentTypeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={fileInputId}>File (PDF, JPEG, PNG, or WebP, max 10 MB)</Label>
              <input
                ref={fileInputRef}
                id={fileInputId}
                name="file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                required
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1 file:text-xs file:font-medium file:text-foreground hover:file:bg-accent"
              />
            </div>
          </div>

          <FormMessage result={state} />

          <SubmitButton variant="outline" size="sm">
            Upload attachment
          </SubmitButton>
        </form>
      )}
    </section>
  );
}
