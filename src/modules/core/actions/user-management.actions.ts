"use server";

import { revalidatePath } from "next/cache";

import {
  changeUserRoleSchema,
  createUserSchema,
  resetUserPasswordSchema,
  setUserApproverSchema,
  userManagementSchema,
} from "../schemas/user-management.schema";
import { actionFailure } from "../services/action-result.service";
import {
  changeUserRoleService,
  createUserService,
  deactivateUserService,
  reactivateUserService,
  resetUserPasswordService,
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
  const actor = await requireRole(
    adminRoles,
    formData.get("approverId") ? "users.approver.set" : "users.approver.clear",
  );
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

export async function changeUserRoleAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.role.change");
  const parsed = changeUserRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await changeUserRoleService(actor, parsed.data.userId, parsed.data.role);
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "User role updated." };
}

export async function resetUserPasswordAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await requireRole(adminRoles, "users.password.reset");
  const parsed = resetUserPasswordSchema.safeParse({
    userId: formData.get("userId"),
    temporaryPassword: formData.get("temporaryPassword"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }

  try {
    await resetUserPasswordService(
      actor,
      parsed.data.userId,
      parsed.data.temporaryPassword,
    );
  } catch (error) {
    return actionFailure(error);
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Temporary password reset." };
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
