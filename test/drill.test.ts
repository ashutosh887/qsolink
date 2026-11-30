// Tests for drill mode: exercise marker, byte budget, callsign last, stored messages marked, /api/key drill flag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import fc from "fast-check";
import { BUDGETS, budgetFor, byteLength, type Mode } from "../src/budget.ts";
import { handleDetailed, type Agent } from "../src/gateway.ts";
import { checkReply } from "../src/part97.ts";
import { deliverMessage } from "../src/deliver.ts";
import { EXERCISE, MESSAGE_MARK, drillAgent, drillFromEnv, markHandled, markReply } from "../src/drill.ts";
import { failureReason } from "../crew/src/netlog.mjs";
import { makeRow } from "../crew/src/traffic.mjs";

const hasWord = (s: string) => new RegExp(`(^| )${EXERCISE}( |$)`).test(s);
const keyOf = (s: string, call: string) => (s.includes(" KEY:") ? s.slice(s.indexOf(" KEY:") + 5, -(call.length + 1)) : null);
import { createServer } from "../src/server.ts";

const modes = Object.keys(BUDGETS) as Mode[];
const callsignArb = fc.constantFrom("N0CALL", "W1AW", "K7ABC", "VE3XYZ/P");

test("drill is off unless QSOLINK_DRILL is 1 or true", () => {
  assert.equal(drillFromEnv({}), false);
  assert.equal(drillFromEnv({ QSOLINK_DRILL: "0" }), false);
  assert.equal(drillFromEnv({ QSOLINK_DRILL: "yes" }), false);
  assert.equal(drillFromEnv({ QSOLINK_DRILL: "1" }), true);
  assert.equal(drillFromEnv({ QSOLINK_DRILL: "TRUE" }), true);
});

test("property: a marked reply carries EXERCISE, fits the budget, ends with the callsign and never throws", () => {
  fc.assert(fc.property(fc.string({ unit: "binary", maxLength: 6000 }), callsignArb, fc.constantFrom(...modes), (text, call, mode) => {
    const out = markReply(text, call, mode);
    assert.ok(hasWord(out), out);
    assert.ok(byteLength(out) <= budgetFor(mode));
    assert.ok(out.endsWith(` ${call}`));
    const verdict = checkReply(out, call);
    if (!verdict.ok) assert.match(verdict.message, /BUSINESS/, "only random business words may fail Part 97, never the signature");
  }), { numRuns: 400 });
});

test("property: marking twice adds the word once", () => {
  fc.assert(fc.property(fc.string({ maxLength: 400 }), callsignArb, (text, call) => {
    const once = markReply(text, call);
    assert.equal(markReply(once, call), once);
  }));
});

test("property: a ghost line keeps ERR: first and the exact line after KEY:", () => {
  const lineArb = fc.string({ minLength: 1, maxLength: 120 }).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s.length > 0);
  fc.assert(fc.property(fc.constantFrom("SEPARATOR", "TX CUT", "NO SOURCE APRS KEY NOT SET"), lineArb, callsignArb, fc.constantFrom(...modes), (reason, line, call, mode) => {
    const out = markReply(`ERR:${reason} KEY:${line}`, call, mode);
    assert.ok(out.startsWith("ERR:"));
    assert.equal(keyOf(out, call), line);
    assert.ok(byteLength(out) <= budgetFor(mode));
    assert.ok(hasWord(out));
  }), { numRuns: 300 });
});

test("property: the drill gateway reply for any line is marked, within budget, signed last, and never throws", async () => {
  const echo: Agent = async (req) => `ANSWER ${JSON.stringify(req)}`;
  await fc.assert(fc.asyncProperty(fc.string({ maxLength: 500 }), callsignArb, fc.constantFrom(...modes), async (line, call, mode) => {
    const handled = await handleDetailed(line, { agent: drillAgent(echo), callsign: call, mode });
    const out = markHandled(handled, call, mode);
    assert.ok(hasWord(out.reply));
    assert.equal(out.reply.startsWith("ERR:"), handled.reply.startsWith("ERR:"), "a ghost line stays a ghost line");
    assert.ok(byteLength(out.reply) <= budgetFor(mode));
    assert.ok(out.reply.endsWith(` ${call}`));
    const budget = out.decisions.find((d) => d.check === "budget");
    assert.equal(budget?.bytes, byteLength(out.reply));
    assert.equal(budget?.decision, "allow");
  }), { numRuns: 300 });
});

test("a long reply is cut to make room for the exercise word", () => {
  const out = markReply("X".repeat(400), "N0CALL");
  assert.equal(byteLength(out), budgetFor());
  assert.match(out, /^X+…TX CUT EXERCISE N0CALL$/);
});

test("a ghost line near the budget cuts the reason, never the line to key", () => {
  const line = `HFAsk:${"Q".repeat(180)}`; // fits unmarked; marking needs 9 bytes more
  const out = markReply(`ERR:NO SOURCE ${"R".repeat(40)} KEY:${line}`, "N0CALL");
  assert.ok(byteLength(out) <= budgetFor());
  assert.equal(keyOf(out, "N0CALL"), line);
  assert.match(out, /^ERR:NO SOURCE R+…TX CUT EXERCISE KEY:/);
});

test("Crew and the net log still read a drill ghost line and a drill refusal", () => {
  const g = markReply("ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT", "N0CALL");
  assert.equal(g, "ERR:SEPARATOR EXERCISE KEY:MSG:N4HUR:BRIDGE OUT N0CALL");
  const row = makeRow({ time: 0, file: "W1AW.txt", line: "MSG N4HUR:BRIDGE OUT", reply: g });
  assert.equal(row.status, "ghost");
  assert.equal(row.ghost, "MSG:N4HUR:BRIDGE OUT");
  assert.equal(failureReason(g), "SEPARATOR");
  const refusal = markReply("ERR:PART97:NO BUSINESS TRAFFIC", "N0CALL");
  assert.equal(refusal, "ERR:PART97:NO BUSINESS TRAFFIC EXERCISE N0CALL");
  assert.equal(failureReason(refusal), "PART97:NO BUSINESS TRAFFIC");
});

test("stored MSG text is marked EXERCISE EXERCISE EXERCISE", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "qsdrill-")), "mailbox.jsonl");
  const env = { QSOLINK_MAILBOX: file, QSOLINK_CALLSIGN: "N0CALL" };
  const agent = drillAgent(async (req) => (req.template === "MSG" ? deliverMessage(req.callsign, req.text, env, req) : null));
  const { reply } = await handleDetailed("MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213", { agent, callsign: "N0CALL" });
  const out = markReply(reply, "N0CALL");
  assert.match(out, /^STORED MSG M1 FOR W1AW ICS213 NR1 EMERGENCY EXERCISE N0CALL$/);
  const stored = JSON.parse(readFileSync(file, "utf8").trim());
  assert.match(stored.text, new RegExp(`MSG:${MESSAGE_MARK} BRIDGE OUT$`));
});

test("drill EMAIL carries EXERCISE in the subject and the mark in the body", async () => {
  let seen: unknown = null;
  const agent = drillAgent(async (req, line) => { seen = { req, line }; return "QUEUED EMAIL TO a@b.org"; });
  await handleDetailed("EMAIL:a@b.org:ALL SAFE:AT SHELTER B", { agent, callsign: "N0CALL" });
  const { req, line } = seen as { req: { subject: string; body: string }; line: string };
  assert.equal(req.subject, "EXERCISE ALL SAFE");
  assert.equal(req.body, `${MESSAGE_MARK} AT SHELTER B`);
  assert.equal(line, `EMAIL:a@b.org:EXERCISE ALL SAFE:${MESSAGE_MARK} AT SHELTER B`);
});

test("the line a Kiro agent reads is rebuilt from the parsed request, modifiers kept", async () => {
  let got = "";
  const agent = drillAgent(async (_req, line) => { got = line; return "QUEUED"; });
  await handleDetailed("MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213", { agent, callsign: "N0CALL" });
  assert.equal(got, `MSG:W1AW:${MESSAGE_MARK} BRIDGE OUT PRI:EMERGENCY FMT:ICS213`);
});

async function post(server: ReturnType<typeof createServer>, line: string) {
  const { port } = server.address() as AddressInfo;
  const r = await fetch(`http://127.0.0.1:${port}/api/key`, { method: "POST", body: JSON.stringify({ line, seed: 1 }) });
  return r.json() as Promise<Record<string, unknown>>;
}

test("/api/key returns drill: true and a marked reply in drill mode, and no drill field when off", async () => {
  const agent: Agent = async () => "Today: Sunny, 50F";
  const on = createServer({ agent, callsign: "N0CALL", dropRate: 0, fadeRate: 0, drill: true, radio: null });
  const off = createServer({ agent, callsign: "N0CALL", dropRate: 0, fadeRate: 0, drill: false, radio: null });
  await new Promise<void>((r) => on.listen(0, "127.0.0.1", r));
  await new Promise<void>((r) => off.listen(0, "127.0.0.1", r));
  try {
    const a = await post(on, "WX:97035");
    assert.equal(a.drill, true);
    assert.equal(a.reply, "Today: Sunny, 50F EXERCISE N0CALL");
    const budget = (a.decisions as { check: string; bytes?: number }[]).find((d) => d.check === "budget");
    assert.equal(budget?.bytes, byteLength(String(a.reply)));
    const b = await post(off, "WX:97035");
    assert.equal("drill" in b, false);
    assert.equal(b.reply, "Today: Sunny, 50F N0CALL");
    const g = await post(on, "WX 97035");
    assert.equal(g.ghost, true);
    assert.equal(g.nextLine, "WX:97035");
    assert.equal(g.reply, "ERR:SEPARATOR EXERCISE KEY:WX:97035 N0CALL");
  } finally {
    on.close();
    off.close();
  }
});

test("a drill reply lost on either leg still names the line to key and says drill", async () => {
  const s = createServer({ agent: async () => "Today: Sunny", callsign: "N0CALL", dropRate: 0.5, fadeRate: 0, drill: true, radio: null, rateLimit: 1000 });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as AddressInfo;
  const seen = new Set<string>();
  try {
    for (let seed = 1; seed < 300 && !(seen.has("lost-up") && seen.has("lost-down")); seed++) {
      const r = await (await fetch(`http://127.0.0.1:${port}/api/key`, { method: "POST", body: JSON.stringify({ line: "WX:97035", seed }) })).json() as Record<string, unknown>;
      seen.add(String(r.status));
      assert.equal(r.drill, true);
      if (r.status === "lost-up") assert.equal(r.reply, "ERR:LINK DROPPED EXERCISE KEY:WX:97035 N0CALL");
      if (r.status === "lost-down") assert.equal(r.nextLine, "WX:97035");
    }
    assert.ok(seen.has("lost-up") && seen.has("lost-down"), [...seen].join(","));
  } finally {
    s.close();
  }
});
