// Tests the pure Bell 103 FSK schedule: framing, frequencies, timing and agreement with src/budget.ts airtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { byteBits, durationSeconds, framedBytes, PAIRS, schedule } from "../site/src/lib/bell103.ts";
import { airtimeSeconds, BAUD as MODE_BAUD } from "../src/budget.ts";

test("a byte is start 0, eight data bits LSB first, stop 1", () => {
  assert.deepEqual(byteBits(0x41), [0, 1, 0, 0, 0, 0, 0, 1, 0, 1]);
  assert.deepEqual(byteBits(0x00), [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(byteBits(0xff), [0, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test("answer pair maps space to 2025 Hz and mark to 2225 Hz; originate to 1070 and 1270", () => {
  const a = schedule("A");
  assert.equal(a.length, 10);
  assert.equal(a[0].hz, 2025);
  assert.equal(a[1].hz, 2225);
  assert.equal(a[9].hz, 2225);
  const o = schedule("A", { pair: "originate" });
  assert.equal(o[0].hz, PAIRS.originate.space);
  assert.equal(o[1].hz, PAIRS.originate.mark);
});

test("symbols run back to back at 300 baud", () => {
  const s = schedule("OK");
  assert.equal(s.length, 20);
  s.forEach((x, i) => {
    assert.ok(Math.abs(x.startS - i / 300) < 1e-12);
    assert.ok(Math.abs(x.durS - 1 / 300) < 1e-12);
  });
});

test("maxBytes truncates the schedule to whole bytes", () => {
  assert.equal(schedule("HELLO WORLD", { maxBytes: 3 }).length, 30);
  assert.equal(schedule("HELLO", { maxBytes: 0 }).length, 0);
});

test("schedule length and duration match budget airtime for any text", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 120 }), fc.integer({ min: 0, max: 400 }), (text, cut) => {
      const n = framedBytes(text, cut).length;
      const s = schedule(text, { maxBytes: cut });
      assert.equal(s.length, n * 10);
      assert.ok(Math.abs(durationSeconds(text, { maxBytes: cut }) - airtimeSeconds(n, "hf300", MODE_BAUD.hf300)) < 1e-9);
      if (s.length) {
        const last = s[s.length - 1];
        assert.ok(Math.abs(last.startS + last.durS - airtimeSeconds(n, "hf300")) < 1e-9);
      }
    }),
  );
});
