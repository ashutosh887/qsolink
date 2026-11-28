// Tests for the template parser and ghost lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, EXAMPLES } from "../src/templates.ts";

test("parses each valid template", () => {
  assert.deepEqual(parse("WX:97035"), { ok: true, template: "WX", zip: "97035" });
  assert.deepEqual(parse("POS:W1AW"), { ok: true, template: "POS", callsign: "W1AW" });
  assert.deepEqual(parse("EMAIL:a@b.org:HI:SEND WATER: NOW"), {
    ok: true, template: "EMAIL", to: "a@b.org", subject: "HI", body: "SEND WATER: NOW",
  });
  assert.deepEqual(parse("MSG:K7ABC:ALL OK"), { ok: true, template: "MSG", callsign: "K7ABC", text: "ALL OK" });
  assert.deepEqual(parse("HFAsk:EVAC ROUTE ZONE 12"), { ok: true, template: "HFAsk", question: "EVAC ROUTE ZONE 12" });
});

test("malformed lines yield one ghost line that ends with a valid template example", () => {
  const bad = ["", "hello", "wx:97035", "WX:9703", "WX 97035", "POS:123", "EMAIL:nobody:S:B", "EMAIL:a@b.org:S", "MSG:W1AW", "HFAsk:", "FOO:bar"];
  for (const line of bad) {
    const r = parse(line);
    assert.equal(r.ok, false, line);
    if (!r.ok) {
      assert.equal(r.ghost.split("\n").length, 1);
      assert.ok(Object.values(EXAMPLES).some((e) => r.ghost.endsWith("KEY:" + e)), r.ghost);
    }
  }
});

test("lowercase template gets a case-specific ghost for that template", () => {
  const r = parse("wx:97035");
  assert.ok(!r.ok && r.ghost === "ERR:CASE KEY:WX:97035");
});
