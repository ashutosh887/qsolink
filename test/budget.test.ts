// Tests for per-mode byte budgets and cutting replies to fit.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { BUDGETS, type Mode, byteLength, fitToBudget, withinBudget, CUT_MARK } from "../src/budget.ts";

test("default budget is 256 bytes at 300 baud", () => {
  assert.equal(BUDGETS.hf300, 256);
});

test("fitToBudget leaves short replies alone", () => {
  assert.equal(fitToBudget("OK W1AW"), "OK W1AW");
});

test("fitToBudget cuts, marks, and stays within budget", () => {
  const out = fitToBudget("x".repeat(1000));
  assert.ok(withinBudget(out));
  assert.ok(out.endsWith(CUT_MARK));
});

test("fitToBudget does not split multi-byte characters", () => {
  const out = fitToBudget("é".repeat(500));
  assert.ok(byteLength(out) <= 256);
  assert.ok(!out.includes("\uFFFD"));
});

const mode = fc.constantFrom(...(Object.keys(BUDGETS) as Mode[]));
const text = fc.oneof(fc.string({ unit: "binary", maxLength: 3000 }), fc.string({ unit: "grapheme", maxLength: 3000 }), fc.string({ maxLength: 3000 }));
const decoder = new TextDecoder("utf-8", { fatal: true });

// Property 5: fitToBudget fits, is valid UTF-8, and is the identity when nothing needs cutting.
test("P5: fitToBudget stays within budget, never splits UTF-8, and is the identity when within budget", () => {
  fc.assert(
    fc.property(text, mode, (t, m) => {
      const out = fitToBudget(t, m);
      assert.ok(byteLength(out) <= BUDGETS[m]);
      decoder.decode(new TextEncoder().encode(out));
      if (byteLength(t) <= BUDGETS[m]) assert.equal(out, t);
    }),
    { numRuns: 1000 },
  );
});

// Property 6: a cut reply is the longest prefix that leaves room for the mark, followed by the mark.
test("P6: a cut reply is a prefix of the input plus CUT_MARK", () => {
  fc.assert(
    fc.property(text, fc.string({ minLength: 1, maxLength: 4 }), mode, (t0, pad, m) => {
      const t = t0 + pad.repeat(Math.ceil(BUDGETS[m] / pad.length) + 1);
      const out = fitToBudget(t, m);
      assert.ok(out.endsWith(CUT_MARK));
      const head = out.slice(0, -CUT_MARK.length);
      assert.ok(t.startsWith(head));
      const next = t.slice(head.length).codePointAt(0)!;
      assert.ok(byteLength(head) + byteLength(String.fromCodePoint(next)) > BUDGETS[m] - byteLength(CUT_MARK));
    }),
    { numRuns: 1000 },
  );
});

// Property 7: fitToBudget is idempotent, and withinBudget agrees with it.
test("P7: fitToBudget is idempotent and its output satisfies withinBudget", () => {
  fc.assert(
    fc.property(text, mode, (t, m) => {
      const once = fitToBudget(t, m);
      assert.equal(fitToBudget(once, m), once);
      assert.ok(withinBudget(once, m));
    }),
    { numRuns: 500 },
  );
});
