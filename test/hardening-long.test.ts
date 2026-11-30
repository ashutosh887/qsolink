// A line too long to answer or repeat gets ERR:TOO LONG with a shorter valid KEY; LANG requests report translated.
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handleDetailed, longLineGhost, type Agent } from "../src/gateway.ts";
import { parse, splitLang } from "../src/templates.ts";
import { budgetFor, byteLength } from "../src/budget.ts";

const none: Agent = async () => null;
const CS = "N0CALL";
const keyOf = (reply: string) => reply.slice(reply.indexOf(" KEY:") + 5, -(CS.length + 1));
const keyParses = (key: string) => { const s = splitLang(key); return s.ok && parse(s.line).ok; };
const W = "BRIDGE OUT AT ROUTE NINE ";

test("a 300-character MSG, EMAIL and HFAsk line gets a shorter valid KEY cut at a word", async () => {
  for (const [line, head] of [
    [`MSG:W1AW:${W.repeat(12)}`.slice(0, 300), "MSG:W1AW:"],
    [`EMAIL:ops@example.org:SUBJ:${W.repeat(12)}`.slice(0, 300), "EMAIL:ops@example.org:SUBJ:"],
    [`HFAsk:${W.repeat(12)}`.slice(0, 300), "HFAsk:"],
  ] as const) {
    const h = await handleDetailed(line, { agent: none, callsign: CS, mode: "hf300" });
    assert.ok(h.reply.startsWith("ERR:TOO LONG KEY:" + head), h.reply);
    assert.ok(byteLength(h.reply) <= budgetFor("hf300") && h.reply.endsWith(" " + CS));
    const key = keyOf(h.reply);
    assert.ok(keyParses(key) && key.length < line.length && !key.includes("..."), key);
    assert.ok(/(NINE|ROUTE|OUT|AT|BRIDGE)$/.test(key), key); // ends on a whole word
  }
});

test("the shortened KEY keeps PRI, FMT and LANG; with no room it is the template example", async () => {
  const h = await handleDetailed(`MSG:W1AW:${W.repeat(12)} PRI:EMERGENCY FMT:ICS213 LANG:ES`, { agent: none, callsign: CS });
  assert.ok(/ PRI:EMERGENCY FMT:ICS213 LANG:ES N0CALL$/.test(h.reply), h.reply);
  const long = await handleDetailed(`EMAIL:${"a".repeat(60)}@example.org:${"S".repeat(200)}:BODY`, { agent: none, callsign: CS });
  assert.ok(keyParses(keyOf(long.reply)), long.reply);
});

test("a lost uplink of an over-long line names a shorter KEY, signed and within budget", () => {
  const line = `MSG:W1AW:${W.repeat(12)}`.slice(0, 300);
  const g = longLineGhost(line, CS, "hf300")!;
  assert.ok(g.startsWith("ERR:TOO LONG KEY:MSG:W1AW:") && g.endsWith(" " + CS) && byteLength(g) <= 256, g);
  assert.equal(longLineGhost("MSG:W1AW:HI", CS, "hf300"), null);
});

test("property: any template and length up to 300 gives a signed reply in budget and a KEY that parses and is not longer", async () => {
  const text = fc.stringMatching(/^[A-Z0-9 ]{1,300}$/).map((t) => t.replace(/\s+/g, " ").trim() || "X");
  const lineArb = fc.oneof(
    text.map((t) => `MSG:W1AW:${t}`), text.map((t) => `HFAsk:${t}`),
    text.map((t) => `EMAIL:ops@example.org:SUBJ:${t}`), text.map((t) => `MSG:W1AW:${t} PRI:WELFARE`),
    text.map((t) => `WX:${t}`), text.map((t) => `POS:${t}`), text.map((t) => t),
  ).map((l) => l.slice(0, 300));
  await fc.assert(fc.asyncProperty(lineArb, fc.constantFrom("hf300" as const, "hf1200" as const), async (line, mode) => {
    const h = await handleDetailed(line, { agent: none, callsign: CS, mode });
    assert.ok(byteLength(h.reply) <= budgetFor(mode), h.reply);
    assert.ok(h.reply.endsWith(" " + CS), h.reply);
    if (h.reply.includes(" KEY:")) {
      const key = keyOf(h.reply);
      assert.ok(keyParses(key), h.reply);
      assert.ok(byteLength(key) <= byteLength(line.trim()) || h.reply.startsWith("ERR:") && !h.reply.startsWith("ERR:TOO LONG") , h.reply);
    }
    const g = longLineGhost(line.trim(), CS, mode);
    if (g) { assert.ok(byteLength(g) <= budgetFor(mode) && g.endsWith(" " + CS)); assert.ok(keyParses(keyOf(g)), g); }
  }), { numRuns: 300 });
});

test("translated is absent without LANG, false when left in English, true when translated", async () => {
  const ok: Agent = async () => "Today: sunny";
  const yes = { translate: async () => "Hoy: soleado N0CALL", squeeze: async () => null, suggest: async () => null, check: async () => null } as never;
  const no = { translate: async () => null, squeeze: async () => null, suggest: async () => null, check: async () => null } as never;
  assert.equal("translated" in (await handleDetailed("WX:97035", { agent: ok, callsign: CS, adaption: yes })), false);
  assert.equal((await handleDetailed("WX:97035 LANG:ES", { agent: ok, callsign: CS, adaption: yes })).translated, true);
  assert.equal((await handleDetailed("WX:97035 LANG:ES", { agent: ok, callsign: CS, adaption: no })).translated, false);
  assert.equal((await handleDetailed("WX:97035 LANG:ES", { agent: ok, callsign: CS })).translated, false);
  assert.equal((await handleDetailed("WX:BAD LANG:ES", { agent: ok, callsign: CS })).translated, false);
});
