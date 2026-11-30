// Hardening tests for the core: callsign signing, business filter, byte budgets, drill, modes, long KEYs, receipts, EMAIL address.
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { endsWithCallsign, isBusiness, checkReply, stationCallsign } from "../src/part97.ts";
import { BUDGETS, budgetFor, byteLength, fitToBudget, modeFromEnv, type Mode } from "../src/budget.ts";
import { markReply } from "../src/drill.ts";
import { handleDetailed, type Agent } from "../src/gateway.ts";
import { parse } from "../src/templates.ts";
import { createTransport } from "../src/transport.ts";

const modes = Object.keys(BUDGETS) as Mode[];

test("an empty or blank callsign falls back to N0CALL and never counts as signed", async () => {
  assert.equal(stationCallsign({ QSOLINK_CALLSIGN: "" }), "N0CALL");
  assert.equal(stationCallsign({ QSOLINK_CALLSIGN: "  " }), "N0CALL");
  assert.equal(endsWithCallsign("Sunny 70F ", ""), false);
  assert.equal(endsWithCallsign("Sunny 70F", "  "), false);
  const h = await handleDetailed("WX:97035", { agent: async () => "Sunny 70F", callsign: "" });
  assert.ok(h.reply.endsWith(" N0CALL"), h.reply);
});

test("the callsign must be a whole last token", () => {
  assert.equal(endsWithCallsign("OK XW1AW", "W1AW"), false);
  assert.equal(endsWithCallsign("OK W1AW", "W1AW"), true);
  assert.equal(endsWithCallsign("W1AW", "W1AW"), true);
  assert.equal(checkReply("OK XW1AW", "W1AW").ok, false);
});

test("a garage sale answer and a welfare report about an employer pass; business wording still fails", async () => {
  assert.equal(checkReply("A garage sale permit is required in most towns W1AW", "W1AW").ok, true);
  const msg = await handleDetailed("MSG:W1AW:my employer closed the plant, all safe", { agent: async () => "QUEUED MSG TO W1AW N0CALL", callsign: "N0CALL" });
  assert.equal(msg.reply, "QUEUED MSG TO W1AW N0CALL");
  for (const bad of ["my employer needs this", "SEND INVOICE", "for hire", "i.n.v.o.i.c.e", "my 3mployer", "sale", "promo"]) assert.equal(isBusiness(bad), true, bad);
});

test("property: fitToBudget never exceeds max, for any max including below the cut mark", () => {
  fc.assert(fc.property(fc.string({ maxLength: 80 }), fc.integer({ min: 0, max: 40 }), (s, max) => {
    assert.ok(byteLength(fitToBudget(s, "hf300", max)) <= max);
  }), { numRuns: 500 });
});

test("property: a drill reply never exceeds the mode's budget, for any ghost reason and any long KEY", () => {
  const reason = fc.constantFrom("SEPARATOR", "TX CUT", "NO SOURCE APRS KEY NOT SET", "TOO LONG");
  fc.assert(fc.property(reason, fc.string({ unit: "grapheme", maxLength: 6000 }), fc.constantFrom("N0CALL", "W1AW", "VE3XYZ/P"), fc.constantFrom(...modes), fc.boolean(), (r, line, cs, mode, ghost) => {
    const out = markReply(ghost ? `ERR:${r} KEY:${line}` : line, cs, mode);
    assert.ok(byteLength(out) <= budgetFor(mode), `${byteLength(out)} > ${budgetFor(mode)}`);
    assert.ok(out.endsWith(` ${cs}`) || out === cs);
    if (ghost && byteLength(`ERR:${r} KEY:${line}`) < 200) assert.ok(out.startsWith("ERR:"));
  }), { numRuns: 400 });
  const edge = `ERR:SEPARATOR KEY:${"X".repeat(218)}`;
  assert.ok(byteLength(markReply(edge, "N0CALL")) <= 256);
});

test("QSOLINK_MODE selects the budget and baud; unknown values fall back", async () => {
  assert.equal(modeFromEnv({ QSOLINK_MODE: "hf1200" }), "hf1200");
  assert.equal(modeFromEnv({ QSOLINK_MODE: "toString" }), "hf300");
  assert.equal(modeFromEnv({}), "hf300");
  const long: Agent = async () => "x".repeat(900);
  const prev = process.env.QSOLINK_MODE;
  process.env.QSOLINK_MODE = "hf1200";
  try {
    const h = await handleDetailed("WX:97035", { agent: long, callsign: "N0CALL" });
    assert.equal(h.decisions.find((d) => d.check === "budget")?.budget, 1024);
    assert.ok(byteLength(h.reply) > 256 && byteLength(h.reply) <= 1024);
  } finally {
    if (prev === undefined) delete process.env.QSOLINK_MODE; else process.env.QSOLINK_MODE = prev;
  }
  const link = createTransport({ QSOLINK_MODE: "hf1200" });
  assert.equal((await link.send("x".repeat(120))).ms, 1000); // 120 bytes x 10 bits at 1200 baud
});

test("a NO SOURCE ghost keeps a long EMAIL line whole when it fits, and says TOO LONG with a visibly cut KEY when it does not", async () => {
  const none: Agent = async () => null;
  const fits = `EMAIL:ops@example.org:ALL SAFE:${"B".repeat(150)}`;
  const a = await handleDetailed(fits, { agent: none, callsign: "N0CALL" });
  assert.equal(a.reply, `ERR:NO SOURCE KEY:${fits} N0CALL`);
  const over = `EMAIL:ops@example.org:ALL SAFE:${"B".repeat(400)}`;
  const b = await handleDetailed(over, { agent: none, callsign: "N0CALL" });
  assert.ok(b.reply.startsWith("ERR:TOO LONG KEY:EMAIL:ops@example.org:ALL SAFE:"), b.reply);
  assert.ok(b.reply.endsWith(" N0CALL") && !b.reply.includes("..."), b.reply);
  assert.ok(byteLength(b.reply) <= 256);
  const key = b.reply.slice("ERR:TOO LONG KEY:".length, -" N0CALL".length);
  assert.equal(parse(key).ok, true);
  // whenever a NO SOURCE KEY is present and not cut, it is the operator's exact line
  // finalize collapses runs of spaces, so the property keys single spaces
  await fc.assert(fc.asyncProperty(fc.string({ minLength: 1, maxLength: 300 }).map((t) => t.replace(/[\u0000-\u001f\u007f-\u009f:]/g, "x").replace(/\s+/g, " ")), async (t) => {
    const line = `MSG:W1AW:${t}`;
    const h = await handleDetailed(line, { agent: none, callsign: "N0CALL" });
    if (h.reply.startsWith("ERR:NO SOURCE KEY:")) assert.equal(h.reply.slice("ERR:NO SOURCE KEY:".length, -" N0CALL".length), line.trim());
    assert.ok(byteLength(h.reply) <= 256);
  }), { numRuns: 100 });
});

test("LANG does not translate a receipt, a ghost line or a refusal", async () => {
  let calls = 0;
  const adaption = { translate: async () => { calls++; return "TRANSLATED"; }, squeeze: async () => null, suggest: async () => null, check: async () => null } as never;
  for (const line of ["MSG:W1AW:HI LANG:ES", "EMAIL:a@b.org:S:B LANG:ES"]) {
    const agent: Agent = async () => (line.startsWith("MSG") ? "STORED MSG M1 FOR W1AW" : "SENT EMAIL TO a@b.org");
    const h = await handleDetailed(line, { agent, callsign: "N0CALL", adaption });
    assert.match(h.reply, /^(STORED|SENT) /);
  }
  const w = await handleDetailed("WX:97035 LANG:ES", { agent: async () => "QUEUED something", callsign: "N0CALL", adaption });
  assert.match(w.reply, /^QUEUED/);
  assert.equal(calls, 0);
});

test("EMAIL addresses: one @, plain local and domain characters, nothing that reaches SMTP as markup", () => {
  for (const ok of ["a@b.org", "first.last+tag@mail.example.co", "ops_1%x@sub-domain.example.org"]) assert.equal(parse(`EMAIL:${ok}:S:B`).ok, true, ok);
  for (const bad of ["a>@b.org", "<a@b.org", "a@b.org>", "a@@b.org", "a@b@c.org", ".a@b.org", "a.@b.org", "a..b@c.org", "a@b", "a@-b.org", "a@b.o", "a@b_c.org", "a b@c.org", `a\u0001@b.org`, "a'@b.org\"x"]) {
    assert.equal(parse(`EMAIL:${bad}:S:B`).ok, false, bad);
  }
});
