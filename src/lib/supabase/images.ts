import "server-only";
import { isJpeg, MAX_IMAGE_BYTES } from "@/lib/image";
import { createClient } from "./server";

const URL_SECONDS = 60 * 60;

/** Temporary links to private images, by path. One that can't be loaded is left out. */
export async function signedUrls(bucket: string, paths: (string | null)[]): Promise<Map<string | null, string>> {
  const wanted = [...new Set(paths.filter((path) => path !== null))];
  if (wanted.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(wanted, URL_SECONDS);
  return new Map(data?.flatMap(({ path, signedUrl }) => (signedUrl ? [[path, signedUrl] as const] : [])));
}

/** Stores or removes the cover a `CoverField` asks for. False when that didn't work. */
export async function saveCover(
  bucket: string,
  path: string,
  formData: FormData,
  setPath: (path: string | null) => PromiseLike<{ error: { message: string } | null }>,
): Promise<boolean> {
  const supabase = await createClient();
  if (formData.get("removeCover") === "1") {
    const { error } = await setPath(null);
    if (!error) await supabase.storage.from(bucket).remove([path]);
    return !error;
  }

  const cover = formData.get("cover");
  if (!(cover instanceof File) || cover.size === 0) return true;
  if (cover.size > MAX_IMAGE_BYTES) return false;
  // The browser names the file type, so check the bytes as well.
  const bytes = new Uint8Array(await cover.arrayBuffer());
  if (!isJpeg(bytes)) return false;

  const upload = await supabase.storage.from(bucket).upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  const { error } = upload.error ? upload : await setPath(path);
  if (error) console.error("Cover upload failed", { bucket, message: error.message });
  return !error;
}
