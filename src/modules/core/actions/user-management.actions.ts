"use server";

import { revalidatePath } from "next/cache";

import {
  createUserSchema,
  setUserApproverSchema,
  userManagementSchema,
} from "../schemas/user-management.schema";
import { actionFailure } from "../services/action-result.service";
import {
  createUserService,
  deactivateUserService,
  reactivateUserService,
  setUserApproverService,
} from "../services/user-management.service";
import { requireRole } from "../services/session.service";
import type { ActionResult } from "../types/action-result.type";

const adminRoles = ["system_administrator"] as const;

export async function createUserAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.create");
  const parsed = createUserSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    role: formData.get("role"),
    temporaryPassword: formData.get("temporaryPassword"),
    isMechanic: formData.get("isMechanic"),
    approverId: formData.get("approverId") ?? "",
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await createUserService(actor, parsed.data);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Account created." };
}

export async function setUserApproverAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.approver.update");
  const parsed = setUserApproverSchema.safeParse({
    userId: formData.get("userId"),
    approverId: formData.get("approverId"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await setUserApproverService(actor, parsed.data.userId, parsed.data.approverId);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Assigned Requisition Approver updated." };
}

export async function deactivateUserAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.deactivate");
  const parsed = userManagementSchema.safeParse({ userId: formData.get("userId") });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await deactivateUserService(actor, parsed.data.userId);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Account deactivated." };
}

export async function reactivateUserAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.reactivate");
  const parsed = userManagementSchema.safeParse({ userId: formData.get("userId") });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await reactivateUserService(actor, parsed.data.userId);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Account reactivated." };
}
