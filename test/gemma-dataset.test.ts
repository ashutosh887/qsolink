// Tests for the Gemma adapter dataset: every generated row passes the squeeze checks, and the generator is deterministic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRows, checkRow, MIN_ROWS } from "../scripts/gemma-dataset.mjs";
import { checkSqueeze, checkTranslation, keepsNumbers } from "../src/adaption.ts";
import { byteLength, BUDGETS } from "../src/budget.ts";

const parts = (row: { prompt: string; completion: string }) => {
  const source = row.prompt.match(/<text>([\s\S]*)<\/text>/)![1];
  const room = Number(row.prompt.match(/at most (\d+) bytes/)![1]);
  const call = row.prompt.match(/callsign (\S+)\./)![1];
  return { source, room, call };
};

test("gemma dataset: every sampled row fits, keeps every number and ends with its callsign", () => {
  const { rows } = buildRows(300);
  assert.equal(rows.length, 300);
  for (const row of rows) {
    const { source, room, call } = parts(row);
    const body = row.completion.slice(0, -call.length).trimEnd();
    const maxBytes = room + byteLength(` ${call}`);
    assert.ok(Object.values(BUDGETS).includes(maxBytes), "limit comes from the budget table");
    assert.ok(byteLength(source) > room, "the source needed shortening");
    assert.ok(checkSqueeze(source, body, room));
    assert.ok(checkTranslation(source, row.completion, call, maxBytes));
    assert.ok(keepsNumbers(source, row.completion));
    assert.ok(checkRow(source, body, row.completion, room, maxBytes, call));
  }
});

test("gemma dataset: rows are unique and the generator is deterministic", () => {
  const a = buildRows(50).rows;
  const b = buildRows(50).rows;
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map((r) => r.prompt)).size, 50);
});

test("gemma dataset: checkRow rejects a completion that drops a number or loses the callsign", () => {
  const src = "Shelter opens at 6 PM at 120 Main Street. ".repeat(8);
  assert.ok(!checkRow(src, "SHELTER 6 PM", "SHELTER 6 PM W1AW", 100, 105, "W1AW"));
  assert.ok(!checkRow(src, "SHELTER 6 PM 120", "SHELTER 6 PM 120", 100, 105, "W1AW"));
  assert.ok(checkRow(src, "SHELTER 6 PM 120", "SHELTER 6 PM 120 W1AW", 100, 105, "W1AW"));
  assert.ok(MIN_ROWS >= 10_000);
});
