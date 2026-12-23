import { z } from "zod";
import type { Facts } from "./facts.ts";
import { hasLink, unbackedFigures } from "./figures.ts";
import { AiError, type AiFunction, type AiProvider, type Turn } from "./provider.ts";

/** Which figures an answer rests on. The figures themselves stay on the page that `href` opens. */
export type Source = Pick<Facts, "title" | "period" | "href">;
export type Answer = { text: string; points: string[]; nextStep: string | null; sources: Source[] };

/** A read-only lookup the model may ask for. It gets checked arguments and answers with figures, or with what is wrong. */
export type Lookup = {
  declaration: AiFunction;
  run(input: unknown): Promise<Facts | string>;
};

export function lookup<Schema extends z.ZodObject>({
  name,
  description,
  parameters,
  run,
}: {
  name: string;
  description: string;
  parameters: Schema;
  run: (input: z.output<Schema>) => Promise<Facts | string>;
}): Lookup {
  return {
    declaration: declare(name, description, parameters),
    async run(input) {
      const parsed = parameters.safeParse(input);
      return parsed.success ? run(parsed.data) : `These arguments don't work: ${z.prettifyError(parsed.error)}`;
    },
  };
}

/** Providers read only part of JSON Schema. Zod checks the rest here. */
export function declare(name: string, description: string, parameters: z.ZodObject): AiFunction {
  const keep = new Set(["type", "properties", "required", "items", "enum", "description"]);
  const simplify = (node: unknown): unknown => {
    if (Array.isArray(node) || typeof node !== "object" || node === null) return node;
    return Object.fromEntries(
      Object.entries(node)
        .filter(([key]) => keep.has(key))
        .map(([key, value]) => [
          key,
          key === "properties"
            ? Object.fromEntries(Object.entries(value).map(([property, schema]) => [property, simplify(schema)]))
            : simplify(value),
        ]),
    );
  };
  return { name, description, parameters: simplify(z.toJSONSchema(parameters, { io: "input" })) as AiFunction["parameters"] };
}

const answerSchema = z.object({
  answer: z.string().trim().min(1).max(1200).describe("The answer in one to four plain sentences, with the period it covers."),
  points: z.array(z.string().trim().min(1).max(300)).max(10).optional().describe("Short list items, when a list helps."),
  next_step: z.string().trim().max(300).optional().describe("One thing worth looking at next. Leave it out if there is none."),
});
const giveAnswer = declare("give_answer", "Shows your finished answer to the person. Always end with this.", answerSchema);

/** The model gets this many replies to look things up and word its answer, and this many lookups. */
const MAX_ROUNDS = 6;
const MAX_LOOKUPS = 8;

/**
 * Answers one question. The model chooses which figures to look up and explains them; POCKET works them out,
 * and refuses an answer with any amount it didn't. Says nothing about who may ask: the caller has checked that,
 * and every lookup reads with the caller's own rights.
 */
export async function answerQuestion({
  provider,
  instructions,
  history = [],
  question,
  lookups = [],
  given = [],
  signal,
  onUse,
}: {
  provider: AiProvider;
  instructions: string;
  /** Earlier questions and answers of this chat, oldest first. */
  history?: Turn[];
  question: string;
  lookups?: Lookup[];
  /** Figures that go along with the question, for when it is clear which ones it is about. */
  given?: Facts[];
  signal: AbortSignal;
  /** Called after every reply, so the use is counted even when no answer comes out of it. */
  onUse: (tokensIn: number, tokensOut: number) => void;
}): Promise<Answer> {
  const text = [question, ...given.map((facts) => `Figures: ${forModel(facts)}`)].join("\n\n");
  const turns: Turn[] = [...history, { from: "user", text }];
  const functions = [...lookups.map(({ declaration }) => declaration), giveAnswer];
  const facts: Facts[] = [...given];
  let lookupsLeft = MAX_LOOKUPS;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const reply = await provider.reply({ instructions, turns, functions, signal });
    onUse(reply.tokensIn, reply.tokensOut);
    if (reply.calls.length === 0) throw new AiError("invalid");
    turns.push({ from: "model", steps: reply.steps });

    const answers = reply.calls.filter(({ name }) => name === giveAnswer.name);
    const others = reply.calls.filter(({ name }) => name !== giveAnswer.name);
    const results = await Promise.all(
      others.map(({ name, input }) => {
        const found = lookups.find(({ declaration }) => declaration.name === name);
        if (!found) return "There is no such function.";
        return lookupsLeft-- > 0 ? found.run(input) : "That was the last lookup. Answer with what you have.";
      }),
    );
    results.forEach((result, index) => {
      if (typeof result !== "string") facts.push(result);
      const { id: callId, name } = others[index];
      turns.push(
        typeof result === "string"
          ? { from: "function", callId, name, result, isError: true }
          : { from: "function", callId, name, result: forModel(result) },
      );
    });

    for (const { id: callId, name, input } of answers) {
      const problem = checkAnswer(input, facts, question);
      if (typeof problem !== "string") return { ...problem, sources: sourcesOf(facts) };
      turns.push({ from: "function", callId, name, result: problem, isError: true });
    }
  }
  if (facts.length === 0) throw new AiError("invalid");
  return plainAnswer(facts);
}

function checkAnswer(input: unknown, facts: Facts[], question: string): Omit<Answer, "sources"> | string {
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return `This answer can't be shown: ${z.prettifyError(parsed.error)}`;
  const { answer, points = [], next_step } = parsed.data;
  const text = [answer, ...points, next_step ?? ""].join("\n");
  if (hasLink(text)) return "Answers can't have links, web addresses or email addresses. Write it without them.";
  const unbacked = unbackedFigures(text, facts, question);
  if (unbacked.length > 0) {
    return (
      `No function result contains these figures: ${unbacked.join("; ")}. Copy amounts exactly as the functions give them, ` +
      "look up what is missing, or leave them out."
    );
  }
  return { text: answer, points, nextStep: next_step || null };
}

/** What the model sees of a lookup: the figures, without the page's address. */
const forModel = ({ title, period, rows, notes }: Facts) =>
  JSON.stringify({ title, period, figures: rows.map(([label, value]) => `${label}: ${value}`), notes });

const sourcesOf = (facts: Facts[]): Source[] => [
  ...new Map(facts.map(({ title, period, href }) => [title + period, { title, period, href }])).values(),
];

/** For when the model found figures but never worded them correctly: the figures speak for themselves. */
function plainAnswer(facts: Facts[]): Answer {
  return {
    text: "I couldn’t put this into words without getting a figure wrong, so here are the figures from your records.",
    points: facts.flatMap(({ rows }) => rows.map(([label, value]) => `${label}: ${value}`)).slice(0, 10),
    nextStep: null,
    sources: sourcesOf(facts),
  };
}
