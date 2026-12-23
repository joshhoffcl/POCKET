"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { invitationSchema, memberRoleSchema, memberSchema, responseSchema } from "./schemas";

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

/**
 * The database makes the token, stores only its hash and returns it once. The link goes back to the
 * person inviting: POCKET has no email service, so nothing is sent.
 */
export async function inviteMember(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = invitationSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { spaceId, email, role } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_to_space", { space: spaceId, address: email, invited_role: role });
  return withLink(saveResult(error, "Invitation created.", "The invitation wasn’t created."), data);
}

export async function renewInvitation(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("renew_space_invitation", { invitation: id.data });
  return withLink(saveResult(error, "New link created.", "The link wasn’t created."), data);
}

async function withLink(result: FormState, token: string | null): Promise<FormState> {
  if (result.status !== "success" || !token) return result;
  return { ...result, values: { link: `${(await headers()).get("origin")}/invite/${token}` } };
}

export async function cancelInvitation(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_space_invitation", { invitation: id.data });
  return saveResult(error, "Invitation cancelled.", "The invitation wasn’t cancelled.");
}

/** Accepting opens the space. The database checks that the account's address is the invited one. */
export async function respondToInvitation(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = responseSchema.safeParse(formValues(formData));
  if (!parsed.success) return unknownRecord;
  const accept = parsed.data.answer === "accept";
  const supabase = await createClient();
  const { data: spaceId, error } = await supabase.rpc("respond_to_space_invitation", { invitation: parsed.data.id, accept });
  const result = saveResult(error, "Invitation declined.", "Your answer wasn’t saved.");
  if (accept && result.status === "success") redirect(`/spaces/${spaceId}`);
  return result;
}

export async function changeRole(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = memberRoleSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { spaceId, memberId, role } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_space_member_role", { space: spaceId, member: memberId, new_role: role });
  return saveResult(error, "Role changed.", "The role wasn’t changed.");
}

/** Removes someone, or leaves the space when it's the signed-in user's own membership. */
export async function endMembership(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = memberSchema.safeParse(formValues(formData));
  if (!parsed.success) return unknownRecord;
  const { spaceId, memberId } = parsed.data;
  const isLeaving = memberId === user.id;
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_space_membership", { space: spaceId, member: memberId });
  const result = saveResult(error, "Member removed.", isLeaving ? "You’re still in the space." : "They weren’t removed.");
  if (isLeaving && result.status === "success") redirect("/spaces");
  return result;
}

export async function transferOwnership(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = memberSchema.safeParse(formValues(formData));
  if (!parsed.success) return unknownRecord;
  const { spaceId, memberId } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_space_ownership", { space: spaceId, member: memberId });
  return saveResult(error, "Ownership transferred.", "You’re still the owner.");
}
