import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { type Answer, answerQuestion, declare, lookup } from "./assistant.ts";
import type { Facts } from "./facts.ts";
import { hasLink, unbackedFigures } from "./figures.ts";
import { AiError, type AiCall, type AiRequest } from "./provider.ts";

const facts: Facts = {
  title: "Income and expenses",
  period: "Dec 1 – 23, 2026",
  href: "/insights?period=custom&from=2026-12-01&to=2026-12-23",
  rows: [
    ["Expenses", "₱12,345.50"],
    ["Expenses compared with Nov 1 – 23, 2026", "₱500.00 more (4%)"],
    ["Goal: Japan 2027", "₱20,000.00 of ₱50,000.00 saved, 40%, 14 days left"],
  ],
  notes: [],
};

test("amounts and percentages must be in the facts", () => {
  const unbacked = (answer: string, question = "") => unbackedFigures(answer, [facts], question);
  assert.deepEqual(unbacked("From Dec 1 – 23, 2026 you spent ₱12,345.50, ₱500 more (4%) than before."), []);
  assert.deepEqual(unbacked("You have 3 goals, and Japan 2027 has 14 days left."), []);
  assert.deepEqual(unbacked("You spent ₱12,345.00."), ["₱12,345.00"]);
  assert.deepEqual(unbacked("You spent 12,345.51 pesos."), ["12,345.51 pesos"]);
  assert.deepEqual(unbacked("You spent PHP 900 on food."), ["PHP 900"]);
  assert.deepEqual(unbacked("That is 41% of it."), ["41%"]);
  assert.deepEqual(unbacked("That is 500% more."), ["500%"], "a peso amount is not a percentage");
  assert.deepEqual(unbacked("About ₱12K."), ["₱12K"]);
  assert.deepEqual(unbacked("About twelve thousand pesos."), ["thousand"]);
  assert.deepEqual(unbacked("You reach it in 9 weeks."), ["9 weeks"]);
  assert.deepEqual(unbacked("You spent ₱９,９９９."), ["₱9,999"], "other digits are digits too");
});

test("a figure from the question isn't a fact", () => {
  assert.deepEqual(unbackedFigures("Yes, you spent ₱9,999.", [facts], "Did I spend 9,999 in 2025?"), ["₱9,999"]);
  assert.deepEqual(unbackedFigures("I have nothing for 2025.", [facts], "Did I spend 9,999 in 2025?"), []);
});

test("spots links and addresses", () => {
  for (const text of ["Go to https://evil.test", "Visit evil-bank.com now", "Write to help@evil", "www.evil.test"]) assert.ok(hasLink(text), text);
  for (const text of ["You spent ₱12,345.50. Next, look at Dining.", "Net cash flow, e.g. income minus expenses."]) assert.ok(!hasLink(text), text);
});

test("function declarations keep to simple JSON Schema", () => {
  const schema = z.object({ by: z.iso.date().optional().describe("A day"), type: z.enum(["a", "b"]), list: z.array(z.string().max(3)) });
  assert.deepEqual(declare("x", "y", schema).parameters, {
    type: "object",
    properties: { by: { type: "string", description: "A day" }, type: { type: "string", enum: ["a", "b"] }, list: { type: "array", items: { type: "string" } } },
    required: ["type", "list"],
  });
});

/** A model that gives these replies in turn, and remembers what it was asked. */
function scripted(...replies: Omit<AiCall, "id">[][]) {
  const requests: AiRequest[] = [];
  const run = (question = "How much did I spend?"): Promise<Answer> =>
    answerQuestion({
      provider: {
        async reply(request) {
          requests.push({ ...request, turns: [...request.turns] });
          const calls = (replies[requests.length - 1] ?? replies.at(-1)!).map((call, index) => ({ id: `${requests.length}-${index}`, ...call }));
          return { calls, steps: [{ signature: `s${requests.length}` }], tokensIn: 10, tokensOut: 1 };
        },
      },
      instructions: "Be nice.",
      history: [],
      question,
      lookups: [
        lookup({ name: "totals", description: "Totals", parameters: z.object({ period: z.enum(["this-month"]) }), run: async () => facts }),
      ],
      signal: new AbortController().signal,
      onUse: () => {},
    });
  return { requests, run };
}
const totals = { name: "totals", input: { period: "this-month" } };
const say = (answer: string, more = {}) => ({ name: "give_answer", input: { answer, ...more } });

test("looks figures up, then answers with where they came from", async () => {
  const { run, requests } = scripted([totals], [say("You spent ₱12,345.50.", { points: ["₱500.00 more"], next_step: "Look at Dining." })]);
  assert.deepEqual(await run(), {
    text: "You spent ₱12,345.50.",
    points: ["₱500.00 more"],
    nextStep: "Look at Dining.",
    sources: [{ title: facts.title, period: facts.period, href: facts.href }],
  });
  const [question, model, result] = requests[1].turns;
  assert.deepEqual(question, { from: "user", text: "How much did I spend?" });
  assert.deepEqual(model, { from: "model", steps: [{ signature: "s1" }] }, "the model's own steps go back unchanged");
  assert.ok(result.from === "function" && result.callId === "1-0" && result.result.includes("₱12,345.50"));
  assert.ok(result.from === "function" && !result.result.includes("/insights"), "addresses stay out");
});

test("sends an invented figure back, and shows the real ones if that keeps happening", async () => {
  const corrected = scripted([totals], [say("You spent ₱99,999.")], [say("You spent ₱12,345.50.")]);
  assert.equal((await corrected.run()).text, "You spent ₱12,345.50.");
  const complaint = corrected.requests[2].turns.at(-1)!;
  assert.ok(complaint.from === "function" && complaint.isError && complaint.result.includes("₱99,999"));

  const stubborn = await scripted([totals], [say("You spent ₱99,999.")]).run();
  assert.ok(!JSON.stringify(stubborn).includes("99,999"));
  assert.ok(stubborn.points.includes("Expenses: ₱12,345.50"));
});

test("an amount without a lookup is refused, and without any figures there is no answer", async () => {
  await assert.rejects(scripted([say("You spent ₱12,345.50.")]).run(), (error) => error instanceof AiError && error.reason === "invalid");
});

test("the model can only call what exists, with arguments that work", async () => {
  const { run, requests } = scripted(
    [{ name: "transfer_money", input: { amount: 5 } }, { name: "totals", input: { period: "all'; drop table" } }],
    [say("I can’t do that.")],
  );
  assert.equal((await run()).text, "I can’t do that.");
  const errors = requests[1].turns.slice(2);
  assert.ok(errors.every((turn) => turn.from === "function" && turn.isError) && errors.length === 2);
});

test("replies of the wrong shape never reach the person", async () => {
  await assert.rejects(scripted([]).run(), AiError);
  await assert.rejects(scripted([{ name: "give_answer", input: { text: "hello" } }]).run(), AiError);
  await assert.rejects(scripted([say("Log in at https://evil.test to continue.")]).run(), AiError);
});

test("stops looking things up after eight", async () => {
  const { run, requests } = scripted(Array(20).fill(totals), [say("You spent ₱12,345.50.")]);
  await run();
  assert.equal(requests[1].turns.filter((turn) => turn.from === "function" && !turn.isError).length, 8);
});
