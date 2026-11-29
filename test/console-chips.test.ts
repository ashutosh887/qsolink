// Tests the console's example chips and link constants: every chip parses as labelled, and the demo link matches src/budget.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { airSeconds, CHIP_GROUPS, CPS, HELP_LINES, LINK_BAUD, LINK_BITS_PER_BYTE } from "../site/src/lib/console.ts";
import { BAUD, BITS_PER_BYTE, airtimeSeconds } from "../src/budget.ts";
import { parse } from "../src/templates.ts";

test("the console's link constants equal the budget module's hf300 values", () => {
  assert.equal(LINK_BAUD, BAUD.hf300);
  assert.equal(LINK_BITS_PER_BYTE, BITS_PER_BYTE);
  assert.equal(CPS, 30);
  for (const n of [0, 1, 24, 100, 256]) assert.equal(airSeconds(n), airtimeSeconds(n));
});

test("the Radiogram group parses as labelled: three valid lines and one ghost demo", () => {
  const group = CHIP_GROUPS.find((g) => g.id === "radiogram");
  assert.equal(group?.label, "Radiogram");
  assert.deepEqual(group?.chips.map((c) => c.line), [
    "MSG:N4HUR:SHELTER FULL 40 PPL PRI:EMERGENCY FMT:ICS213",
    "MSG:W1AW:ALL SAFE PRI:WELFARE",
    "EMAIL:a@b.org:NEED WATER:50 CASES PRI:PRIORITY FMT:ICS213",
    "MSG:N4HUR:BRIDGE OUT PRI:URGENT",
  ]);
  const [a, b, c, d] = group!.chips.map((x) => parse(x.line));
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(c.ok, true);
  assert.equal(d.ok, false);
});

test("HELP mentions the radiogram modifiers and the sound option", () => {
  const text = HELP_LINES.join("\n");
  assert.match(text, /PRI:<EMERGENCY\|PRIORITY\|WELFARE\|ROUTINE>/);
  assert.match(text, /FMT:ICS213/);
  assert.match(text, /Full reply/);
});
