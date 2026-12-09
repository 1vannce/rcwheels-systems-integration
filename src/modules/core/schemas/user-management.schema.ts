import { z } from "zod";

import { appRoles } from "../types/role.type";
import { temporaryPasswordSchema } from "./auth.schema";

function positiveId(message: string) {
  return z.coerce.number({ message }).int({ message }).positive({ message });
}

const userId = positiveId("Choose a user.");
const role = z.enum(appRoles, { message: "Choose a valid role." });
const approverId = z.union([
  z.literal("").transform(() => null),
  positiveId("Choose a valid Requisition Approver."),
]);

export const setUserApproverSchema = z.object({
  userId,
  approverId,
});

export const userManagementSchema = z.object({ userId });

export const changeUserRoleSchema = z.object({
  userId,
  role,
});

export const resetUserPasswordSchema = z.object({
  userId,
  temporaryPassword: temporaryPasswordSchema,
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(1, "Enter a full name."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.")),
  role,
  temporaryPassword: temporaryPasswordSchema,
  isMechanic: z
    .union([z.literal("on"), z.null()])
    .transform((value) => value === "on"),
  approverId: approverId.optional().transform((value) => value ?? null),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
