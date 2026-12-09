import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForbiddenError } from "../types/error.type";
import type { AppUser } from "../types/user.type";

import {
  createUserService,
  deactivateUserService,
  reactivateUserService,
  setUserApproverService,
} from "../services/user-management.service";
import { requireRole } from "../services/session.service";
import {
  createUserAction,
  deactivateUserAction,
  reactivateUserAction,
  setUserApproverAction,
} from "./user-management.actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../services/session.service", () => ({ requireRole: vi.fn() }));
vi.mock("../services/user-management.service", () => ({
  createUserService: vi.fn(),
  deactivateUserService: vi.fn(),
  reactivateUserService: vi.fn(),
  setUserApproverService: vi.fn(),
}));

const administrator: AppUser = {
  userId: 7,
  fullName: "Test Administrator",
  email: "admin@rcwheels.test",
  role: "system_administrator",
  approverId: null,
};

function form(values: Record<string, string>): FormData {
  const data = new FormData();

  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }

  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue(administrator);
});

describe("user management actions", () => {
  it("requires the system administrator and validates new account fields", async () => {
    const result = await createUserAction(
      null,
      form({
        fullName: "New User",
        email: " NEW.USER@example.com ",
        role: "requester",
        temporaryPassword: "temporary123",
        isMechanic: "on",
        approverId: "",
      }),
    );

    expect(requireRole).toHaveBeenCalledWith(
      ["system_administrator"],
      "users.create",
    );
    expect(createUserService).toHaveBeenCalledWith(administrator, {
      fullName: "New User",
      email: "new.user@example.com",
      role: "requester",
      temporaryPassword: "temporary123",
      isMechanic: true,
      approverId: null,
    });
    expect(result).toEqual({ ok: true, message: "Account created." });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/users");
  });

  it("rejects an invalid temporary password before calling the service", async () => {
    const result = await createUserAction(
      null,
      form({
        fullName: "New User",
        email: "new.user@example.com",
        role: "requester",
        temporaryPassword: "short",
        approverId: "",
      }),
    );

    expect(result).toEqual({
      ok: false,
      error: "Temporary password must be at least 8 characters.",
    });
    expect(createUserService).not.toHaveBeenCalled();
  });

  it("requires the system administrator and validates approver updates", async () => {
    const result = await setUserApproverAction(
      null,
      form({ userId: "12", approverId: "" }),
    );

    expect(requireRole).toHaveBeenCalledWith(
      ["system_administrator"],
      "users.approver.update",
    );
    expect(setUserApproverService).toHaveBeenCalledWith(administrator, 12, null);
    expect(result).toEqual({
      ok: true,
      message: "Assigned Requisition Approver updated.",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/users");
  });

  it("does not call a service when form input is invalid", async () => {
    const result = await setUserApproverAction(
      null,
      form({ userId: "0", approverId: "2" }),
    );

    expect(result.ok).toBe(false);
    expect(setUserApproverService).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a missing approver field instead of treating it as a clear", async () => {
    const result = await setUserApproverAction(null, form({ userId: "12" }));

    expect(result.ok).toBe(false);
    expect(setUserApproverService).not.toHaveBeenCalled();
  });

  it("deactivates only the requested target using the session actor", async () => {
    const result = await deactivateUserAction(null, form({ userId: "12" }));

    expect(requireRole).toHaveBeenCalledWith(
      ["system_administrator"],
      "users.deactivate",
    );
    expect(deactivateUserService).toHaveBeenCalledWith(administrator, 12);
    expect(result).toEqual({ ok: true, message: "Account deactivated." });
  });

  it("reactivates only the requested target using the session actor", async () => {
    const result = await reactivateUserAction(null, form({ userId: "12" }));

    expect(requireRole).toHaveBeenCalledWith(
      ["system_administrator"],
      "users.reactivate",
    );
    expect(reactivateUserService).toHaveBeenCalledWith(administrator, 12);
    expect(result).toEqual({ ok: true, message: "Account reactivated." });
  });

  it("returns service refusals as form errors", async () => {
    vi.mocked(deactivateUserService).mockRejectedValue(
      new ForbiddenError("This action is not allowed."),
    );

    await expect(
      deactivateUserAction(null, form({ userId: "12" })),
    ).resolves.toEqual({ ok: false, error: "This action is not allowed." });
  });
});
