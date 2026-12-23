import { requireUser } from "@/features/auth/session";
import { today } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

// One person's records. No shared cache may keep them, and neither may the browser.
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

/** Everything the signed-in person stored, as one file. Nothing is kept, so there is no link to leak. */
export async function GET() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) {
    console.error("Data export failed", { code: error.code });
    return new Response("Your file couldn’t be made. Go back and try again in a minute.", { status: 503, headers });
  }
  // As a stream, because the host refuses a response of more than 4.5 MB that comes in one piece.
  return new Response(new Blob([JSON.stringify(data, null, 2)]).stream(), {
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="pocket-my-data-${today()}.json"`,
    },
  });
}
