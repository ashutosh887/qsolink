// Tests for per-mode byte budgets and cutting replies to fit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUDGETS, byteLength, fitToBudget, withinBudget, CUT_MARK } from "../src/budget.ts";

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
