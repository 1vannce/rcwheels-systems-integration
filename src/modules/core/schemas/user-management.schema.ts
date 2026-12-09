import { z } from "zod";

import { appRoles } from "../types/role.type";
import { temporaryPasswordSchema } from "./auth.schema";

const userId = z.coerce.number().int().positive();

export const setUserApproverSchema = z.object({
  userId,
  approverId: z.union([
    z.literal("").transform(() => null),
    z.coerce.number().int().positive(),
  ]),
});

export const userManagementSchema = z.object({ userId });

export const changeUserRoleSchema = z.object({
  userId,
  role: z.enum(appRoles),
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
  role: z.enum(appRoles),
  temporaryPassword: temporaryPasswordSchema,
  isMechanic: z
    .union([z.literal("on"), z.null()])
    .transform((value) => value === "on"),
  approverId: z
    .union([
      z.literal("").transform(() => null),
      z.coerce.number().int().positive(),
    ])
    .optional()
    .transform((value) => value ?? null),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
