import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  ACCOUNT,
  changeDraft,
  draftsKey,
  forgetAccount,
  keepDraft,
  parseDrafts,
  readStored,
  rememberAccount,
  removeDraft,
} from "./drafts.ts";

const ana = "11111111-1111-4111-8111-111111111111";
const ben = "22222222-2222-4222-8222-222222222222";
const category = "33333333-3333-4333-8333-333333333333";
const id = (number: number) => `44444444-4444-4444-8444-${String(number).padStart(12, "0")}`;

const stored = new Map<string, string>();
Object.assign(globalThis, {
  window: new EventTarget(),
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

function form(changes: Record<string, string> = {}) {
  const formData = new FormData();
  const values = { id: id(1), type: "expense", title: "Lunch", amount: "120.50", categoryId: category, date: "2026-01-05" };
  Object.entries({ ...values, paymentMethod: "", pocketId: "", notes: "", ...changes }).forEach(([name, value]) =>
    formData.set(name, value),
  );
  return formData;
}
const drafts = (owner: string) => parseDrafts(readStored(draftsKey(owner)));
const use = (owner: string) => rememberAccount({ owner, categories: [] });

beforeEach(() => stored.clear());

test("a draft says it isn't saved, and stays with whoever wrote it", () => {
  use(ana);
  const state = keepDraft(form());
  assert.equal(state.status, "success");
  assert.match(state.message ?? "", /isn’t saved to POCKET/);
  assert.equal(drafts(ana)[0].values.title, "Lunch");
  use(ben);
  assert.deepEqual(drafts(ben), []);
  assert.equal(drafts(ana).length, 1);
});

test("without a known account, or with wrong values, nothing is kept", () => {
  assert.equal(keepDraft(form()).status, "error");
  use(ana);
  assert.ok(keepDraft(form({ amount: "-5" })).errors?.amount);
  assert.ok(keepDraft(form({ date: "2999-01-01" })).errors?.date);
  assert.deepEqual(drafts(ana), []);
});

test("editing replaces the draft and clears its problem", () => {
  use(ana);
  keepDraft(form());
  changeDraft(ana, id(1), { problem: "Already recorded", canAccept: true });
  keepDraft(form({ title: "Dinner" }));
  assert.equal(drafts(ana).length, 1);
  assert.equal(drafts(ana)[0].values.title, "Dinner");
  assert.equal(drafts(ana)[0].problem, null);
  assert.equal(drafts(ana)[0].canAccept, false);
});

test("a draft that was edited while it was sent isn't thrown away", () => {
  use(ana);
  keepDraft(form());
  removeDraft(ana, { id: id(1), keptAt: "an earlier version" });
  assert.equal(drafts(ana).length, 1);
  removeDraft(ana, drafts(ana)[0]);
  assert.equal(readStored(draftsKey(ana)), null);
});

test("at most 50 wait, and an edit of one of them still works", () => {
  use(ana);
  for (let number = 1; number <= 50; number++) assert.equal(keepDraft(form({ id: id(number) })).status, "success");
  assert.equal(keepDraft(form({ id: id(51) })).status, "error");
  assert.equal(keepDraft(form({ id: id(50), title: "Changed" })).status, "success");
  assert.equal(drafts(ana).length, 50);
});

test("logging out leaves nothing of the account, and broken storage is ignored", () => {
  use(ana);
  keepDraft(form());
  forgetAccount();
  assert.equal(readStored(ACCOUNT), null);
  assert.equal(readStored(draftsKey(ana)), null);
  stored.set(draftsKey(ana), "{not json");
  assert.deepEqual(drafts(ana), []);
  stored.set(draftsKey(ana), '[{"id":"x"}]');
  assert.deepEqual(drafts(ana), []);
});
