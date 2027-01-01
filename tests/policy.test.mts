import assert from "node:assert/strict";
import { test } from "node:test";
import { level, noSignals, redact, risk } from "../lib/policy.ts";

const r = (s: object, invites = 0) => level(risk({ ...noSignals(), ...s }, invites));

test("long numbers are hidden, money is kept", () => {
  assert.equal(redact("my social is 987-65-4321 okay"), "my social is [number] okay");
  assert.equal(redact("it is 987, 65, 4321."), "it is [number].");
  assert.equal(redact("nine eight seven, six five, four three two one"), "[number]");
  assert.equal(redact("card 4111 1111 1111 1111"), "card [number]");
  assert.equal(redact("call (614) 555-0142 now"), "call (614) [number] now");
  assert.equal(redact("el código es cuatro ocho dos nueve uno tres"), "el código es [number]");
  assert.equal(redact("withdraw $9,800 today"), "withdraw $9,800 today");
  assert.equal(redact("Withdraw 9,800 $ and"), "Withdraw 9,800 $ and");
  assert.equal(redact("Withdraw 9800 USD and"), "Withdraw 9800 USD and");
  assert.equal(redact("Withdraw 9,800 and move it"), "Withdraw 9,800 and move it");
  assert.equal(redact("the code is 482,913 okay"), "the code is [number] okay");
  assert.equal(redact("it is 98,765, 4321 okay"), "it is [number] okay");
  assert.equal(redact("envió 1,500 dólares"), "envió 1,500 dólares");
  assert.equal(redact("one or two people"), "one or two people");
});
test("one weak signal is not an alarm", () => {
  assert.equal(r({ authority: 1 }), "quiet");
  assert.equal(r({ money: 0.95, urgency: 0.9 }), "quiet");
});
test("combined pressure is", () => {
  assert.equal(r({ authority: 1, threat: 1 }), "careful");
  assert.equal(r({ authority: 1, threat: 1, isolation: 1 }), "hangup");
  assert.equal(r({ authority: 1, secret: 1 }), "hangup");
});
test("a caller who invites checking lowers the risk", () => {
  assert.ok(risk({ ...noSignals(), authority: 1 }, 1) < risk({ ...noSignals(), authority: 1 }, 0));
});
