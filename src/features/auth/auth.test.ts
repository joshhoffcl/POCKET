import assert from "node:assert/strict";
import { test } from "node:test";
import { beganWithEmailLink } from "./email-link.ts";
import { loginSchema, registerSchema } from "./schemas.ts";

const valid = {
  fullName: "  Ana Cruz ",
  email: " ana@pocket.test ",
  password: "Baguio2026trip",
  confirmPassword: "Baguio2026trip",
  agreed: "on",
};
const errorsFor = (changes: Partial<Record<keyof typeof valid, string | undefined>>) =>
  registerSchema.safeParse({ ...valid, ...changes }).error?.flatten().fieldErrors ?? {};

test("register trims the name and email and accepts a strong password", () => {
  const parsed = registerSchema.parse(valid);
  assert.equal(parsed.fullName, "Ana Cruz");
  assert.equal(parsed.email, "ana@pocket.test");
});

test("register rejects each weak password for its own reason", () => {
  const weak = { Short1Aa: /10 characters/, baguio2026trip: /uppercase/, BAGUIO2026TRIP: /lowercase/, BaguioCityTrip: /number/ };
  for (const [password, reason] of Object.entries(weak)) {
    assert.match(errorsFor({ password, confirmPassword: password }).password?.[0] ?? "", reason, password);
  }
  const tooLong = `Aa1${"₱".repeat(24)}`; // 27 characters, 75 bytes
  assert.match(errorsFor({ password: tooLong, confirmPassword: tooLong }).password?.[0] ?? "", /shorter/);
});

test("register needs the terms agreed to", () => {
  assert.match(errorsFor({ agreed: undefined }).agreed?.[0] ?? "", /Tick this/);
  assert.match(errorsFor({ agreed: "off" }).agreed?.[0] ?? "", /Tick this/);
});

test("register reports a mismatch even when other fields are wrong", () => {
  const errors = errorsFor({ fullName: " ", email: "nope", confirmPassword: "Different2026" });
  assert.deepEqual(Object.keys(errors).sort(), ["confirmPassword", "email", "fullName"]);
});

test("login does not hint at the password rules", () => {
  assert.ok(loginSchema.safeParse({ email: "ana@pocket.test", password: "x" }).success);
});

test("only recent email-link sessions may reset a password", () => {
  const now = 1_800_000_000;
  const began = (method: string, age: number) => beganWithEmailLink([{ method, timestamp: now - age }], now);
  assert.equal(began("recovery", 60), true);
  assert.equal(began("otp", 60), true);
  assert.equal(began("password", 60), false);
  assert.equal(began("recovery", 3601), false);
  assert.equal(beganWithEmailLink(undefined, now), false);
});
