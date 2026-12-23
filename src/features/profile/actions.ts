"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { fullNameSchema } from "@/features/auth/schemas";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { isJpeg, MAX_IMAGE_BYTES } from "@/lib/image";
import { createClient } from "@/lib/supabase/server";

const profileSchema = z.object({ fullName: fullNameSchema });

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = { fullName: String(formData.get("fullName") ?? "") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return invalidFields(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", user.id)
    .select("id")
    .single();
  if (error) {
    console.error("Profile update failed", { code: error.code });
    return { status: "error", message: "Your name wasn’t saved. Try again in a minute.", values };
  }
  refresh();
  return { status: "success", message: "Name saved.", values: parsed.data };
}

export async function updatePhoto(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > MAX_IMAGE_BYTES) {
    return { status: "error", message: "Choose an image under 1 MB." };
  }
  // The browser names the file type, so check the bytes as well.
  const bytes = new Uint8Array(await photo.arrayBuffer());
  if (!isJpeg(bytes)) return { status: "error", message: "That file isn’t a photo we can use. Try a JPG or PNG." };

  const supabase = await createClient();
  const path = `${user.id}/avatar`;
  const upload = await supabase.storage.from("avatars").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  const { error } = upload.error
    ? upload
    : await supabase.from("profiles").update({ avatar_url: path }).eq("id", user.id).select("id").single();
  if (error) {
    console.error("Photo update failed", { name: error.name, message: error.message });
    return { status: "error", message: "Your photo wasn’t saved. Try again in a minute." };
  }
  refresh();
  return { status: "success", message: "Photo updated." };
}
