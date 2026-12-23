import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { fetchWithTimeLimit } from "./config.ts";

test("a Supabase that never answers is given up on after 15 seconds, and not asked again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const asked = t.mock.method(
    globalThis,
    "fetch",
    (_: unknown, init: RequestInit) =>
      new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))),
  );
  const supabase = createClient("https://example.test", "key", { global: { fetch: fetchWithTimeLimit } });

  let settled = false;
  const reading = supabase.from("goals").select().then((result) => ((settled = true), result));
  await new Promise(setImmediate);
  t.mock.timers.tick(14_999);
  await new Promise(setImmediate);
  assert.equal(settled, false);

  t.mock.timers.tick(1);
  assert.ok((await reading).error);
  assert.equal(asked.mock.callCount(), 1);
});
