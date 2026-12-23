import "server-only";
import { cookies } from "next/headers";

/** Remembers which address is waiting for confirmation, so it never appears in a URL. */
export const PENDING_EMAIL_COOKIE = "pocket-pending-email";

export async function getPendingEmail() {
  return (await cookies()).get(PENDING_EMAIL_COOKIE)?.value;
}
