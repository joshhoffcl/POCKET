import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { gemini } from "./gemini.ts";
import { AiError } from "./provider.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

const provider = gemini({ apiKey: "secret-key", model: "some-model", url: "https://ai.test/interactions" });
const request = {
  instructions: "Rules",
  turns: [
    { from: "user" as const, text: "Hi", jpeg: new Uint8Array([255, 216, 255]) },
    { from: "model" as const, steps: [{ type: "thought", signature: "abc" }] },
    { from: "function" as const, callId: "c1", name: "totals", result: "{}", isError: true },
  ],
  functions: [{ name: "totals", description: "Totals", parameters: { type: "object" } }],
  signal: new AbortController().signal,
};
const answers = (status: number, body: unknown) => {
  const sent: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), init: init! });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  return sent;
};
const reason = (expected: AiError["reason"]) => (error: unknown) => error instanceof AiError && error.reason === expected;

test("asks Google not to store anything, with the key in a header", async () => {
  const call = { type: "function_call", id: "c2", name: "totals", arguments: { period: "this-month" } };
  const sent = answers(200, {
    status: "requires_action",
    steps: [{ type: "thought", signature: "x" }, call],
    usage: { total_input_tokens: 12, total_output_tokens: 3 },
  });
  assert.deepEqual(await provider.reply(request), {
    calls: [{ id: "c2", name: "totals", input: { period: "this-month" } }],
    steps: [{ type: "thought", signature: "x" }, call],
    tokensIn: 12,
    tokensOut: 3,
  });
  assert.equal(sent[0].url, "https://ai.test/interactions", "the key is never in the address");
  assert.equal(new Headers(sent[0].init.headers).get("x-goog-api-key"), "secret-key");
  const body = JSON.parse(String(sent[0].init.body));
  assert.equal(body.store, false);
  assert.equal(body.generation_config.tool_choice, "any");
  assert.deepEqual(body.input, [
    { type: "user_input", content: [{ type: "text", text: "Hi" }, { type: "image", data: "/9j/", mime_type: "image/jpeg" }] },
    { type: "thought", signature: "abc" },
    { type: "function_result", call_id: "c1", name: "totals", result: [{ type: "text", text: "{}" }], is_error: true },
  ]);
});

test("names what went wrong, and logs only the status", async () => {
  const logged: unknown[] = [];
  console.error = (...parts: unknown[]) => logged.push(...parts);
  for (const [status, expected] of [[429, "busy"], [403, "not-set-up"], [503, "unavailable"], [400, "invalid"]] as const) {
    answers(status, { error: { message: "You sent: my salary is 30,000" } });
    await assert.rejects(provider.reply(request), reason(expected));
  }
  assert.ok(!JSON.stringify(logged).includes("salary"));
});

test("refuses replies that are cut off, blocked or not what was agreed", async () => {
  for (const body of [
    { status: "incomplete", steps: [] },
    { status: "failed" },
    { status: "completed", steps: [{ type: "function_call", name: "x" }] },
    { hello: "world" },
    "<html>",
  ]) {
    answers(200, body);
    await assert.rejects(provider.reply(request), reason("invalid"), JSON.stringify(body));
  }
});

test("tells a timeout from a lost connection", async () => {
  globalThis.fetch = () => Promise.reject(new TypeError("fetch failed"));
  await assert.rejects(provider.reply(request), reason("unavailable"));
  await assert.rejects(provider.reply({ ...request, signal: AbortSignal.abort() }), reason("timeout"));
});
