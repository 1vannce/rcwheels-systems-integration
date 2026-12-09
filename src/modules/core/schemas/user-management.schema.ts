import { z } from "zod";

const userId = z.coerce.number().int().positive();

export const setUserApproverSchema = z.object({
  userId,
  approverId: z.union([
    z.literal("").transform(() => null),
    z.coerce.number().int().positive(),
  ]),
});

export const userManagementSchema = z.object({ userId });
