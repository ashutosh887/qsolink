// Tests for the radio room's console helpers (site/src/lib/console.ts) and ghost-line extraction against the proof set.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { handle } from "../src/gateway.ts";
import { parse } from "../src/templates.ts";
import { airtimeSeconds, BITS_PER_BYTE, BAUD } from "../src/budget.ts";
import {
  CHIP_GROUPS, CPS, DISASTER_DAY, LINK_BAUD, LINK_BITS_PER_BYTE, airSeconds, checkText, checksSummary, historyLines, isLinkFailure, keyLine, localCommand, quipFor,
  type Decision,
} from "../site/src/lib/console.ts";
import { ghostHint } from "../site/src/lib/compose.ts";

const CS = "K1ABC";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const respond = (status: number, body: unknown) => { globalThis.fetch = (async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as typeof fetch; };

test("localCommand accepts help, ?, clear and history in any case with spaces, and nothing else", () => {
  fc.assert(fc.property(fc.constantFrom("help", "?", "clear", "history"), fc.constantFrom("", " ", "\t"), fc.boolean(), (w, pad, up) => {
    const cmd = localCommand(pad + (up ? w.toUpperCase() : w) + pad);
    assert.equal(cmd, w === "?" ? "help" : w);
  }));
  fc.assert(fc.property(fc.string(), (s) => {
    const w = s.trim().toLowerCase();
    if (!["help", "?", "clear", "history"].includes(w)) assert.equal(localCommand(s), null);
  }));
  assert.equal(localCommand("HELP ME"), null);
  assert.equal(localCommand("WX:97035"), null);
});

test("isLinkFailure: any non-ok status, or the gateway's own TX CUT and LINK DROPPED ghosts", () => {
  assert.ok(isLinkFailure({ status: "lost-up", reply: "" }));
  assert.ok(isLinkFailure({ status: "ok", reply: "ERR:TX CUT KEY:WX:97035" }));
  assert.ok(isLinkFailure({ status: "ok", reply: "ERR:LINK DROPPED KEY:WX:97035" }));
  assert.ok(!isLinkFailure({ status: "ok", reply: "ERR:BAD ZIP KEY:WX:97035 K1ABC" }));
  assert.ok(!isLinkFailure({ status: "ok", reply: "Today: Rain K1ABC" }));
  fc.assert(fc.property(fc.constantFrom("lost-up", "cut-up", "lost-down"), fc.string(), (status, reply) => assert.ok(isLinkFailure({ status, reply }))));
});

test("quipFor always returns text, and the check helpers describe every decision", () => {
  const d = fc.record({ check: fc.string(), decision: fc.constantFrom<"allow" | "block">("allow", "block"), reason: fc.string(), bytes: fc.option(fc.nat(), { nil: null }), budget: fc.option(fc.nat(), { nil: null }) });
  fc.assert(fc.property(fc.string(), fc.array(d, { maxLength: 5 }), (reply, ds: Decision[]) => {
    assert.ok(quipFor(reply).length > 0);
    ds.forEach((x) => assert.ok(checkText(x).startsWith(x.check)));
    assert.match(checksSummary(ds), /^Checks: /);
  }));
  assert.equal(checksSummary([{ check: "budget", decision: "allow", reason: "", bytes: 1, budget: 256 }]), "Checks: 1 of 1 ok");
  assert.equal(checkText({ check: "budget", decision: "allow", reason: "", bytes: 102, budget: 256 }), "budget 102/256 ok");
  assert.equal(checkText({ check: "part97", decision: "block", reason: "NO BUSINESS TRAFFIC", bytes: null, budget: null }), "part97 blocked: NO BUSINESS TRAFFIC");
  assert.equal(quipFor("ERR:PART97:NO BUSINESS TRAFFIC K1ABC"), "Business traffic stays off the air. Part 97 is strict.");
});

test("the demo link constants agree with src/budget.ts", () => {
  assert.equal(LINK_BAUD, BAUD.hf300);
  assert.equal(LINK_BITS_PER_BYTE, BITS_PER_BYTE);
  assert.equal(CPS, LINK_BAUD / LINK_BITS_PER_BYTE);
  fc.assert(fc.property(fc.nat({ max: 5000 }), (n) => assert.ok(Math.abs(airSeconds(n) - airtimeSeconds(n, "hf300")) < 1e-9)));
});

test("historyLines numbers each line and says so when empty", () => {
  assert.deepEqual(historyLines([]), ["No lines keyed yet."]);
  fc.assert(fc.property(fc.array(fc.string(), { minLength: 1, maxLength: 12 }), (l) => assert.equal(historyLines(l).length, l.length)));
});

test("every example chip parses as labelled: only the Mistakes group and PRI:URGENT fail", async () => {
  for (const g of CHIP_GROUPS) {
    for (const c of g.chips) {
      const failsOnPurpose = g.id === "oops" || c.line.includes("PRI:URGENT") || c.line.startsWith("WX:97035 LANG:XX");
      const base = c.line.replace(/ LANG:[A-Z]{2}$/, "");
      if (!failsOnPurpose) assert.ok(parse(base).ok, c.line);
      else {
        const reply = await handle(c.line, { agent: async () => "OK", callsign: CS });
        if (reply.startsWith("ERR:") && reply.includes(" KEY:")) assert.ok(parse(reply.slice(reply.indexOf(" KEY:") + 5, -(CS.length + 1))).ok, `${c.line} -> ${reply}`);
      }
    }
  }
});

test("disaster day lines: four parse, and the recover step ends in a ghost whose KEY parses", async () => {
  for (const s of DISASTER_DAY.steps) {
    const reply = await handle(s.line, { agent: async () => "OK", callsign: CS });
    if (s.recover) {
      assert.match(reply, /^ERR:/);
      assert.ok(parse(reply.slice(reply.indexOf(" KEY:") + 5, -(CS.length + 1))).ok);
    } else assert.ok(parse(s.line).ok, s.line);
  }
});

test("ghost KEY extraction matches what the gateway emits for every request in proof/", async () => {
  const rows = readFileSync(new URL("../proof/messages.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { id: string; line: string; malformed: boolean });
  assert.equal(rows.length, 200);
  let ghosts = 0;
  for (const row of rows) {
    // a null agent makes valid lines ghost too (ERR:NO SOURCE KEY:<line>)
    for (const agent of [async () => "OK", async () => null]) {
      const reply = await handle(row.line, { agent, callsign: CS });
      if (!reply.startsWith("ERR:") || !reply.includes(" KEY:")) continue;
      ghosts++;
      const key = reply.slice(reply.indexOf(" KEY:") + 5, -(CS.length + 1));
      assert.ok(reply.endsWith(" " + CS), row.id);
      assert.equal(ghostHint(reply, key).line, key, `${row.id}: ${reply}`);
      assert.equal(ghostHint(reply, null).line, key, `${row.id} (no nextLine): ${reply}`);
      assert.ok(parse(key).ok, `${row.id}: ${reply}`);
    }
  }
  assert.ok(ghosts >= 30, `only ${ghosts} ghosts`);
});

test("keyLine maps HTTP outcomes: 429 limited, 502 to 504 offline, other errors, thrown fetch offline", async () => {
  respond(429, { error: "slow down" });
  assert.deepEqual(await keyLine("WX:97035"), { kind: "limited", error: "slow down" });
  for (const s of [502, 503, 504]) { respond(s, "<html>"); assert.deepEqual(await keyLine("x"), { kind: "offline" }); }
  respond(400, { error: "bad body" });
  assert.deepEqual(await keyLine("x"), { kind: "error", error: "bad body" });
  respond(500, "not json");
  assert.deepEqual(await keyLine("x"), { kind: "error", error: "HTTP 500" });
  globalThis.fetch = (async () => { throw new TypeError("network"); }) as typeof fetch;
  assert.deepEqual(await keyLine("x"), { kind: "offline" });
});

test("keyLine validates the response body: bad shapes are offline, good ones keep only valid decisions", async () => {
  for (const body of [null, [], "x", { status: "weird" }, { status: "ok" }, { status: "ok", up: { ms: 1 }, down: { ms: 1, bytes: 1 } }]) {
    respond(200, body as never);
    assert.deepEqual(await keyLine("x"), { kind: "offline" });
  }
  respond(200, {
    status: "ok", reply: "R K1ABC", ghost: true, nextLine: "WX:97035", up: { ms: 1, bytes: 2 }, down: { ms: 3, bytes: 4 }, budget: 256, callsign: "K1ABC", adaption: "bogus",
    decisions: [{ check: "budget", decision: "allow", reason: "ok", bytes: 4, budget: 256 }, { check: "x", decision: "maybe", reason: "" }, null, { decision: "allow" }, { check: "template", decision: "block", reason: "r" }],
  });
  const out = await keyLine("x");
  assert.equal(out.kind, "result");
  if (out.kind !== "result") return;
  assert.equal(out.result.adaption, null);
  assert.deepEqual(out.result.decisions.map((d) => [d.check, d.bytes]), [["budget", 4], ["template", null]]);
  assert.equal(out.result.ghost, true);
});
