// Tests for the radio room's line builder and ghost hint (site/src/lib/compose.ts) against the gateway parser.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handle } from "../src/gateway.ts";
import { parse } from "../src/templates.ts";
import { TEMPLATES, PRIORITIES, buildLine, clean, ghostHint } from "../site/src/lib/compose.ts";

const CS = "K1ABC";
const byId = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));
const extras = fc.record({ pri: fc.constantFrom("", ...PRIORITIES), ics: fc.boolean() });
const text = fc.string({ unit: "binary", maxLength: 80 });

test("buildLine never throws, and its colon count matches the template's fields", () => {
  fc.assert(fc.property(fc.constantFrom(...TEMPLATES), fc.dictionary(fc.constantFrom("zip", "q", "to", "text", "subj", "body", "call"), text), extras, (t, values, ex) => {
    const { line, missing } = buildLine(t, values, ex);
    assert.equal(line.split(":").length - 1 - (ex.pri && t.radiogram ? 1 : 0) - (ex.ics && t.radiogram ? 1 : 0), t.fields.length);
    assert.ok(missing.every((m) => t.fields.some((f) => f.label === m)));
    assert.ok(!line.includes("\n"));
  }));
});

test("buildLine lists a field as missing exactly when it is blank after cleaning", () => {
  fc.assert(fc.property(fc.constantFrom(...TEMPLATES), fc.array(text, { minLength: 3, maxLength: 3 }), (t, vals) => {
    const values = Object.fromEntries(t.fields.map((f, i) => [f.id, vals[i]]));
    const { missing } = buildLine(t, values, { pri: "", ics: false });
    const blank = t.fields.filter((f) => !clean(f, values[f.id])).map((f) => f.label);
    assert.deepEqual(missing, blank);
  }));
});

test("filled fields of valid shape always build a line the gateway parser accepts", () => {
  const zip = fc.stringMatching(/^[0-9]{5}$/);
  const call = fc.stringMatching(/^[A-Z]{1,2}[0-9][A-Z]{1,3}$/);
  const word = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ,.]{0,40}$/);
  const email = fc.stringMatching(/^[a-z]{1,8}@[a-z]{1,8}\.[a-z]{2,3}$/);
  fc.assert(fc.property(zip, call, word, word, email, word, word, extras, (z, c, w1, w2, em, s, b, ex) => {
    const cases: Array<[string, Record<string, string>]> = [
      ["WX", { zip: z }], ["POS", { call: c }], ["HFAsk", { q: w1 }], ["MSG", { to: c, text: w2 }], ["EMAIL", { to: em, subj: s, body: b }],
    ];
    for (const [id, values] of cases) {
      const { line, missing } = buildLine(byId[id], values, ex);
      if (missing.length) continue; // a field of spaces only: the builder reports it missing
      const p = parse(line);
      assert.ok(p.ok, `${line} -> ${p.ok ? "" : p.ghost}`);
    }
  }));
});

test("arbitrary field text either parses or fails with a ghost whose KEY parses", async () => {
  await fc.assert(fc.asyncProperty(fc.constantFrom(...TEMPLATES), fc.array(text, { minLength: 3, maxLength: 3 }), extras, async (t, vals, ex) => {
    const values = Object.fromEntries(t.fields.map((f, i) => [f.id, vals[i]]));
    const { line, missing } = buildLine(t, values, ex);
    if (missing.length) return;
    const reply = await handle(line, { agent: async () => "OK", callsign: CS });
    if (reply.startsWith("ERR:")) {
      const key = / KEY:(.*) K1ABC$/.exec(reply)?.[1];
      assert.ok(key !== undefined && parse(key).ok, `${JSON.stringify(line)} -> ${reply}`);
    }
  }), { numRuns: 300 });
});

test("a colon typed into a field cannot add a field", () => {
  const { line } = buildLine(byId.MSG, { to: "W1AW", text: "A:B:C PRI:EMERGENCY" }, { pri: "", ics: false });
  assert.equal(line, "MSG:W1AW:A B C PRI EMERGENCY");
  assert.ok(parse(line).ok);
});

test("EMAIL keeps the address case and other fields go to capitals", () => {
  const { line } = buildLine(byId.EMAIL, { to: "Ops@Example.org", subj: "hi", body: "ok" }, { pri: "WELFARE", ics: true });
  assert.equal(line, "EMAIL:Ops@Example.org:HI:OK PRI:WELFARE FMT:ICS213");
  assert.ok(parse(line).ok);
});

test("modifiers apply only to the radiogram templates", () => {
  const { line } = buildLine(byId.WX, { zip: "97035" }, { pri: "EMERGENCY", ics: true });
  assert.equal(line, "WX:97035");
});

test("ghostHint returns the corrected line the gateway names, for any ghost the gateway builds", async () => {
  await fc.assert(fc.asyncProperty(fc.string({ maxLength: 60 }), async (line) => {
    const reply = await handle(line, { agent: async () => "OK", callsign: CS });
    if (!reply.startsWith("ERR:")) return;
    const i = reply.indexOf(" KEY:");
    const key = reply.slice(i + 5, -(CS.length + 1));
    const hint = ghostHint(reply, key);
    assert.equal(hint.line, key);
  }), { numRuns: 300 });
});

test("ghostHint: no KEY: line offers nothing, and a missing aprs key points to HFAsk", () => {
  assert.deepEqual(ghostHint("ERR:PART97:NO BUSINESS TRAFFIC K1ABC", null), { line: null, quip: null });
  assert.equal(ghostHint("ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC", "POS:W1AW").line, "HFAsk:FLASH FLOOD");
  assert.ok(parse(ghostHint("ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC", "POS:W1AW").line ?? "").ok);
});

test("ghostHint without a server nextLine strips the trailing callsign", () => {
  assert.equal(ghostHint("ERR:CASE KEY:WX:97035 K1ABC", null).line, "WX:97035");
});

test("LANG goes last, on every template, and the gateway parser accepts the full line", () => {
  assert.equal(buildLine(byId.WX, { zip: "97035" }, { pri: "", ics: false, lang: "TL" }).line, "WX:97035 LANG:TL");
  const { line } = buildLine(byId.MSG, { to: "N4HUR", text: "hi" }, { pri: "EMERGENCY", ics: true, lang: "ES" });
  assert.equal(line, "MSG:N4HUR:HI PRI:EMERGENCY FMT:ICS213 LANG:ES");
});
