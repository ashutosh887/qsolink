// Tests airtime in src/budget.ts: bytes*10/baud, monotonic in bytes, and one shared calculation with the transport.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { airtimeMs, airtimeSeconds, BAUD, BUDGETS, type Mode } from "../src/budget.ts";
import { airtimeMs as linkAirtimeMs } from "../src/transport.ts";

const modes = Object.keys(BUDGETS) as Mode[];

test("a full hf300 reply takes 256*10/300 seconds", () => {
  assert.ok(Math.abs(airtimeSeconds(256, "hf300") - 8.5333333) < 1e-6);
  assert.equal(airtimeMs(30, 300), 1000);
});

test("airtime equals bytes*10/baud for every mode", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 5000 }), fc.constantFrom(...modes), (bytes, mode) => {
      assert.ok(Math.abs(airtimeSeconds(bytes, mode) - (bytes * 10) / BAUD[mode]) < 1e-9);
    }),
  );
});

test("airtime never decreases as bytes grow", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 5000 }), fc.constantFrom(...modes), (a, b, mode) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      assert.ok(airtimeSeconds(lo, mode) <= airtimeSeconds(hi, mode));
    }),
  );
});

test("the transport uses the same airtime calculation", () => {
  assert.equal(linkAirtimeMs, airtimeMs);
});
