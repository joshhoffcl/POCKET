import type { z } from "zod";

/** What a Server Action returns to `ActionForm`. */
export type FormState = {
  status?: "success" | "error";
  message?: string;
  errors?: Record<string, string[] | undefined>;
  /** Sent back so a failed submit keeps what was typed. Never include passwords. */
  values?: Record<string, string>;
};

export type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

export function invalidFields(error: z.ZodError, values?: FormState["values"]): FormState {
  return { status: "error", errors: error.flatten().fieldErrors, values };
}
