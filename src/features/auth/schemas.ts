import { z } from "zod";

export const passwordRules = "At least 10 characters, with an uppercase letter, a lowercase letter and a number.";

const email = z.string().trim().pipe(z.email("Enter an email address like name@example.com."));

// Supabase enforces the same rules. Keep them in step with supabase/config.toml.
const newPassword = z
  .string()
  .min(10, "Use at least 10 characters.")
  .regex(/[a-z]/, "Add a lowercase letter.")
  .regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password, up to 72 characters.");

const matches = (data: { password: string; confirmPassword: string }) => data.password === data.confirmPassword;
const mismatch = { path: ["confirmPassword"], message: "The passwords don’t match.", when: () => true };

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, "Enter your full name.")
  .max(100, "Use 100 characters or fewer.");

export const emailSchema = z.object({ email });

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    email,
    password: newPassword,
    confirmPassword: z.string(),
    agreed: z.literal("on", "Tick this to create an account."),
  })
  .refine(matches, mismatch);

export const newPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine(matches, mismatch);
