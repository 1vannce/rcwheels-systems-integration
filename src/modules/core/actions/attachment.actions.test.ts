import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BlockedActionError } from "../index";
import { uploadAttachment } from "../services/attachment.service";
import { requireUser } from "../services/session.service";
import { uploadAttachmentAction } from "./attachment.actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../services/session.service", () => ({ requireUser: vi.fn() }));
vi.mock("../services/attachment.service", () => ({ uploadAttachment: vi.fn() }));

const fakeUser = {
  userId: 7,
  fullName: "Carla Mendez",
  email: "carla@example.com",
  role: "purchasing_staff" as const,
  approverId: null,
  isActive: true,
};

function makeForm(overrides: Record<string, string | File | undefined> = {}): FormData {
  const data = new FormData();
  const entries: Record<string, string | File | undefined> = {
    targetKind: "purchase_order",
    targetId: "12",
    documentType: "Purchase order",
    file: new File(["%PDF-1.4"], "PO-0012.pdf", { type: "application/pdf" }),
    returnPath: "/purchasing/orders/12",
    ...overrides,
  };

  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined) {
      data.set(key, value);
    }
  }

  return data;
}

describe("uploadAttachmentAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(fakeUser);
  });

  it("uploads a valid file and revalidates the returnPath", async () => {
    vi.mocked(uploadAttachment).mockResolvedValue({ attachmentId: 99 });

    const result = await uploadAttachmentAction(null, makeForm());

    expect(result).toEqual({
      ok: true,
      message: "Document attached.",
    });
    expect(uploadAttachment).toHaveBeenCalledWith(fakeUser, {
      target: { kind: "purchase_order", id: 12 },
      documentType: "Purchase order",
      file: expect.any(File),
    });
    expect(revalidatePath).toHaveBeenCalledWith("/purchasing/orders/12");
  });

  it("returns fieldErrors when targetKind or documentType fails validation", async () => {
    const result = await uploadAttachmentAction(
      null,
      makeForm({ targetKind: "invalid_kind", documentType: "" }),
    );

    expect(result.ok).toBe(false);
    expect(uploadAttachment).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("does not revalidate non-path returnPath values", async () => {
    vi.mocked(uploadAttachment).mockResolvedValue({ attachmentId: 100 });

    const result = await uploadAttachmentAction(
      null,
      makeForm({ returnPath: "https://example.com/evil" }),
    );

    expect(result.ok).toBe(true);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("surfaces BlockedActionError messages cleanly", async () => {
    vi.mocked(uploadAttachment).mockRejectedValue(
      new BlockedActionError("Your role cannot attach documents to this record.", {
        entityType: "purchase_orders",
        entityId: 12,
        action: "attachment.upload",
        details: { targetKind: "purchase_order" },
      }),
    );

    const result = await uploadAttachmentAction(null, makeForm());

    expect(result).toEqual({
      ok: false,
      error: "Your role cannot attach documents to this record.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
