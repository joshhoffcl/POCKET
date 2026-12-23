"use server";

import { type AuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { legal } from "@/config/legal";
import { type FormState, invalidFields } from "@/lib/form-state";
import { cookieOptions } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { beganWithEmailLink } from "./email-link";
import { INVITE_COOKIE, pendingInvitePath } from "./invite-cookie";
import { PENDING_EMAIL_COOKIE } from "./pending-email";
import { emailSchema, loginSchema, newPasswordSchema, registerSchema } from "./schemas";
import { getClaims, requireUser } from "./session";

const UNAVAILABLE = "We couldn’t reach the sign-in service. Check your connection and try again.";

export async function register(_: FormState, formData: FormData): Promise<FormState> {
  const input = Object.fromEntries(formData) as Record<string, string>;
  const values = { fullName: input.fullName, email: input.email, agreed: input.agreed };
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return invalidFields(parsed.error, values);

  const { fullName, email, password } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, agreed_to: legal.version }, emailRedirectTo: await callbackUrl() },
  });

  // An address that is already registered gets the same screen, so nobody can look up who has an account.
  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
    if (error.code === "weak_password") {
      return { status: "error", errors: { password: ["Choose a stronger password."] }, values };
    }
    if (error.code === "email_address_invalid") {
      return { status: "error", errors: { email: ["This address can’t receive email. Try another one."] }, values };
    }
    return { status: "error", message: describe(error), values };
  }

  await rememberPendingEmail(email);
  redirect("/verify-email");
}

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const input = Object.fromEntries(formData) as Record<string, string>;
  const values = { email: input.email };
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return invalidFields(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  // Supabase only says this once the password is right, so it reveals nothing to a stranger.
  if (error?.code === "email_not_confirmed") {
    await rememberPendingEmail(parsed.data.email);
    redirect("/verify-email");
  }
  if (error) return { status: "error", message: describe(error), values };
  const jar = await cookies();
  const invitePath = pendingInvitePath(jar);
  if (invitePath) jar.delete(INVITE_COOKIE);
  redirect(invitePath ?? "/dashboard");
}

/** Signs out this browser only. Other devices stay signed in. */
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function resendVerification(_: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = emailSchema.safeParse(values);
  if (!parsed.success) return invalidFields(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: await callbackUrl() },
  });
  return emailRequested(error, values, "If that address still needs confirming, a new link is on its way.");
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = emailSchema.safeParse(values);
  if (!parsed.success) return invalidFields(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: await callbackUrl("recovery"),
  });
  return emailRequested(error, values, "If that address has a POCKET account, a reset link is on its way.");
}

/** The same email, for someone who is signed in. Their address comes from the session, not the form. */
export async function requestOwnPasswordReset(): Promise<FormState> {
  const user = await requireUser();
  if (!user.email) return { status: "error", message: "Your account has no email address to send a link to." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
    redirectTo: await callbackUrl("recovery"),
  });
  if (error) return { status: "error", message: describe(error) };
  return { status: "success", message: `We sent a reset link to ${user.email}.` };
}

export async function resetPassword(_: FormState, formData: FormData): Promise<FormState> {
  const claims = await getClaims();
  if (!beganWithEmailLink(claims?.amr)) redirect("/reset-password");

  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error?.code === "same_password") {
    return { status: "error", errors: { password: ["Choose a password that’s different from your old one."] } };
  }
  if (error?.code === "weak_password") {
    return { status: "error", errors: { password: ["Choose a stronger password."] } };
  }
  if (error) return { status: "error", message: describe(error) };

  // Whoever knew the old password loses access everywhere.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) await supabase.auth.signOut({ scope: "local" });
  redirect("/login?notice=password-updated");
}

/** Emailed links return here. Supabase refuses any origin that isn't on the project's allow list. */
async function callbackUrl(type?: "recovery") {
  const origin = (await headers()).get("origin");
  return `${origin}/auth/callback${type ? `?type=${type}` : ""}`;
}

async function rememberPendingEmail(email: string) {
  (await cookies()).set(PENDING_EMAIL_COOKIE, email, {
    ...cookieOptions,
    httpOnly: true,
    path: "/verify-email",
    maxAge: 60 * 60,
  });
}

/**
 * Gives the same reply whether or not the account exists. Only failures that would
 * happen for any address are shown. The rest go to the server log.
 */
function emailRequested(error: AuthError | null, values: FormState["values"], message: string): FormState {
  if (error && (isAuthRetryableFetchError(error) || error.code === "over_request_rate_limit")) {
    return { status: "error", message: describe(error), values };
  }
  if (error) logAuthError(error);
  return { status: "success", message: `${message} You can ask for one link a minute.`, values };
}

function describe(error: AuthError): string {
  if (isAuthRetryableFetchError(error)) {
    logAuthError(error);
    return UNAVAILABLE;
  }
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don’t match. Check both and try again.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
    case "over_email_send_rate_limit":
      return "We’ve sent too many emails recently. Try again in an hour.";
    case "email_address_not_authorized":
      logAuthError(error);
      return "POCKET can’t send email to this address yet. Its email service still needs to be set up.";
    default:
      logAuthError(error);
      return "Something went wrong on our side. Try again in a few minutes.";
  }
}

/** Codes only: messages can contain the person's email address. Without an answer there is no code, so the kind of error is logged. */
function logAuthError(error: AuthError) {
  console.error("Supabase Auth error", { code: error.code ?? error.name, status: error.status });
}
