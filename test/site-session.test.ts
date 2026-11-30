// Tests for the radio room's explain, missions and session logic (site/src/lib/explain.ts, missions.ts, session.ts).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { explain } from "../site/src/lib/explain.ts";
import { MISSIONS, START, advance, fold } from "../site/src/lib/missions.ts";
import { addToSession, loadSession, takeFirstSend, toExchange, type Exchange } from "../site/src/lib/session.ts";
import type { KeyResult, LinkStatus } from "../site/src/lib/console.ts";

class Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}
const g = globalThis as Record<string, unknown>;
beforeEach(() => { g.sessionStorage = new Store(); g.localStorage = new Store(); });

const status = fc.constantFrom<LinkStatus>("ok", "lost-up", "cut-up", "lost-down");
const decision = fc.record({
  check: fc.constantFrom("template", "budget", "part97"), decision: fc.constantFrom<"allow" | "block">("allow", "block"),
  reason: fc.string(), bytes: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }), budget: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }),
});
const exchange: fc.Arbitrary<Exchange> = fc.record({
  line: fc.string({ unit: "binary" }), reply: fc.oneof(fc.string({ unit: "binary" }), fc.string().map((s) => `ERR:${s}`), fc.constantFrom("ERR:PART97:NO BUSINESS TRAFFIC K1ABC", "ERR:NO SOURCE KEY NOT SET KEY:POS:W1AW K1ABC")),
  ghost: fc.boolean(), status, nextLine: fc.option(fc.string(), { nil: null }), decisions: fc.array(decision, { maxLength: 4 }),
  bytes: fc.integer({ min: 0, max: 5000 }), budget: fc.integer({ min: 0, max: 5000 }), callsign: fc.option(fc.stringMatching(/^[A-Z0-9]{3,8}$/), { nil: null }),
});

test("explain never throws and always returns non-empty plain text", () => {
  fc.assert(fc.property(exchange, (ex) => {
    const m = explain(ex);
    assert.ok(["ok", "ghost", "lost"].includes(m.tone));
    assert.ok(m.title.trim().length > 0 && m.body.trim().length > 0);
    assert.ok(!/[<>]|undefined|NaN|\[object/.test(m.title + m.body), m.body);
  }), { numRuns: 1000 });
});

test("explain says business traffic for the Part 97 refusal on a delivered reply", () => {
  fc.assert(fc.property(exchange, (ex) => {
    const m = explain({ ...ex, status: "ok", ghost: true, reply: "ERR:PART97:NO BUSINESS TRAFFIC K1ABC" });
    assert.equal(m.tone, "ghost");
    assert.match(m.body, /business traffic/i);
  }));
});

test("explain marks a link loss as lost, whatever the reply says", () => {
  fc.assert(fc.property(exchange, fc.constantFrom<LinkStatus>("lost-up", "cut-up", "lost-down"), (ex, st) => {
    assert.equal(explain({ ...ex, status: st }).tone, "lost");
  }));
});

const outcome = fc.record({ status, ghost: fc.boolean(), reply: fc.string(), nextLine: fc.option(fc.string(), { nil: null }) });
const step = fc.record({ line: fc.string(), r: outcome });

test("missions: a failed, ghost or empty reply never marks a mission done", () => {
  fc.assert(fc.property(fc.array(step, { maxLength: 12 }), (steps) => {
    let p = START;
    for (const { line, r } of steps) {
      const before = p.done.size;
      p = advance(p, line, r);
      if (r.status !== "ok" || r.ghost || r.reply.length === 0) assert.equal(p.done.size, before);
    }
  }));
});

test("missions: forecast, ask and radiogram need a whole reply to the matching line", () => {
  const whole = { status: "ok" as const, ghost: false, reply: "OK K1ABC", nextLine: null };
  assert.ok(advance(START, "WX:97035", whole).done.has("forecast"));
  assert.ok(advance(START, "HFAsk:FLASH FLOOD", whole).done.has("ask"));
  assert.ok(advance(START, "MSG:N4HUR:HI PRI:EMERGENCY", whole).done.has("radiogram"));
  assert.ok(!advance(START, "MSG:N4HUR:HI PRI:WELFARE", whole).done.has("radiogram"));
  assert.equal(advance(START, "WX:97035", { ...whole, status: "lost-down" }).done.size, 0);
  assert.equal(advance(START, "WX:97035", { ...whole, ghost: true, reply: "ERR:BAD ZIP KEY:WX:97035 K1ABC", nextLine: "WX:97035" }).done.size, 0);
});

test("missions: recover needs the corrected line keyed after a real ghost, not a repeat of the same line", () => {
  const ghost = { status: "ok" as const, ghost: true, reply: "ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT K1ABC", nextLine: "MSG:N4HUR:BRIDGE OUT" };
  const whole = { status: "ok" as const, ghost: false, reply: "QUEUED K1ABC", nextLine: null };
  let p = advance(START, "MSG N4HUR:BRIDGE OUT", ghost);
  assert.equal(p.pending, "MSG:N4HUR:BRIDGE OUT");
  assert.ok(advance(p, "MSG:N4HUR:BRIDGE OUT", whole).done.has("recover"));
  assert.ok(!advance(p, "MSG:N4HUR:SOMETHING ELSE", whole).done.has("recover"));
  // a link-failure ghost names the same line again and is not a fix
  p = advance(START, "WX:97035", { status: "ok", ghost: true, reply: "ERR:TX CUT KEY:WX:97035", nextLine: "WX:97035" });
  assert.equal(p.pending, null);
  p = advance(START, "MSG N4HUR:X", { ...ghost, nextLine: "MSG N4HUR:X" });
  assert.equal(p.pending, null);
});

test("missions: fold equals advancing one exchange at a time, and ids are the four missions", () => {
  fc.assert(fc.property(fc.array(step.map(({ line, r }) => ({ line, ...r })), { maxLength: 10 }), (list) => {
    let p = START;
    for (const e of list) p = advance(p, e.line, e);
    assert.deepEqual([...fold(list).done].sort(), [...p.done].sort());
    for (const id of fold(list).done) assert.ok(MISSIONS.some((m) => m.id === id));
  }));
});

test("session: add then load round-trips and keeps at most 20, newest last", () => {
  fc.assert(fc.property(fc.array(exchange, { maxLength: 30 }), (list) => {
    g.sessionStorage = new Store();
    for (const ex of list) addToSession(ex);
    const got = loadSession();
    assert.equal(got.length, Math.min(20, list.length));
    assert.deepEqual(got, list.slice(-20).map((e) => ({ ...e, decisions: e.decisions.map((d) => ({ ...d })) })));
  }));
});

test("session: corrupt, non-array and invalid entries are dropped without throwing", () => {
  const s = g.sessionStorage as Store;
  s.setItem("qsolink-session", "{not json");
  assert.deepEqual(loadSession(), []);
  s.setItem("qsolink-session", JSON.stringify({ a: 1 }));
  assert.deepEqual(loadSession(), []);
  const ok = { line: "WX:97035", reply: "R", ghost: false, status: "ok", nextLine: null, decisions: [], bytes: 1, budget: 256, callsign: null };
  s.setItem("qsolink-session", JSON.stringify([null, 5, { ...ok, status: "weird" }, { ...ok, decisions: [null] }, { ...ok, bytes: "1" }, ok]));
  assert.deepEqual(loadSession(), [ok]);
  s.setItem("qsolink-session", JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ ...ok, line: `L${i}` }))));
  assert.equal(loadSession().length, 20);
  assert.equal(loadSession()[19].line, "L49");
});

test("session: storage that throws (private mode, none at all) never throws out", () => {
  g.sessionStorage = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  g.localStorage = g.sessionStorage;
  assert.deepEqual(loadSession(), []);
  assert.equal(addToSession({ line: "x", reply: "", ghost: false, status: "ok", nextLine: null, decisions: [], bytes: 0, budget: 256, callsign: null }).length, 1);
  assert.equal(takeFirstSend(), false);
  delete g.sessionStorage;
  assert.deepEqual(loadSession(), []);
});

test("takeFirstSend is true once per browser", () => {
  assert.equal(takeFirstSend(), true);
  assert.equal(takeFirstSend(), false);
});

test("toExchange blanks the reply when the line never arrived and defaults the budget", () => {
  const base: KeyResult = { status: "ok", reply: "R", ghost: false, nextLine: null, up: { ms: 1, bytes: 1 }, down: { ms: 1, bytes: 7 }, budget: null, callsign: "K1ABC", adaption: null, decisions: [] };
  assert.equal(toExchange("L", { ...base, status: "lost-up" }).reply, "");
  assert.equal(toExchange("L", { ...base, status: "cut-up" }).reply, "");
  const ex = toExchange("L", base);
  assert.equal(ex.reply, "R");
  assert.equal(ex.budget, 256);
  assert.equal(ex.bytes, 7);
});
