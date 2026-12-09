import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const temporaryPasswordSchema = z
  .string()
  .min(8, "Temporary password must be at least 8 characters.");
