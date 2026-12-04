import { NextResponse } from "next/server";

import { getAttachmentDownloadUrl, getCurrentUser } from "@/modules/core";

/**
 * Generates a short-lived signed download URL for an attachment in the private
 * `documents` bucket and redirects the signed-in user to it.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const attachmentId = Number((await context.params).attachmentId);

  if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
    return NextResponse.json({ error: "Invalid attachment ID" }, { status: 400 });
  }

  const signedUrl = await getAttachmentDownloadUrl(attachmentId);

  if (!signedUrl) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  return NextResponse.redirect(signedUrl);
}
