// Tests for the template parser and ghost lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, EXAMPLES } from "../src/templates.ts";

const keyOf = (ghost: string) => ghost.slice(ghost.indexOf(" KEY:") + 5);

test("parses each valid template", () => {
  assert.deepEqual(parse("WX:97035"), { ok: true, template: "WX", zip: "97035" });
  assert.deepEqual(parse("POS:W1AW"), { ok: true, template: "POS", callsign: "W1AW" });
  assert.deepEqual(parse("EMAIL:a@b.org:HI:SEND WATER: NOW"), {
    ok: true, template: "EMAIL", to: "a@b.org", subject: "HI", body: "SEND WATER: NOW",
  });
  assert.deepEqual(parse("MSG:K7ABC:ALL OK"), { ok: true, template: "MSG", callsign: "K7ABC", text: "ALL OK" });
  assert.deepEqual(parse("HFAsk:EVAC ROUTE ZONE 12"), { ok: true, template: "HFAsk", question: "EVAC ROUTE ZONE 12" });
});

test("malformed lines yield one ghost line whose KEY parses", () => {
  const bad = ["", "hello", "wx:97035", "WX:9703", "WX 97035", "POS:123", "EMAIL:nobody:S:B", "EMAIL:a@b.org:S", "MSG:W1AW", "HFAsk:", "FOO:bar"];
  for (const line of bad) {
    const r = parse(line);
    assert.equal(r.ok, false, line);
    if (!r.ok) {
      assert.equal(r.ghost.split("\n").length, 1);
      assert.ok(parse(keyOf(r.ghost)).ok, r.ghost);
    }
  }
});

test("lowercase template gets a case-specific ghost for that template", () => {
  const r = parse("wx:97035");
  assert.ok(!r.ok && r.ghost === "ERR:CASE KEY:WX:97035");
});

test("mechanical slips are repaired into the operator's own line", () => {
  const cases: [string, string][] = [
    ["wx:90012", "ERR:CASE KEY:WX:90012"],
    ["Hfask:FIRST AID FOR BURNS", "ERR:CASE KEY:HFAsk:FIRST AID FOR BURNS"],
    ["MSG N4HUR:BRIDGE OUT", "ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT"],
    ["PLEASE EMAIL:a@b.org:SAFE:AT SHELTER", "ERR:EXTRA WORDS KEY:EMAIL:a@b.org:SAFE:AT SHELTER"],
  ];
  for (const [line, want] of cases) {
    const r = parse(line);
    assert.ok(!r.ok && r.ghost === want, `${line} -> ${!r.ok && r.ghost}`);
  }
});

test("content errors fall back to the template example", () => {
  const r = parse("WX:9703");
  assert.ok(!r.ok && r.ghost === `ERR:BAD ZIP KEY:${EXAMPLES.WX}`);
});
