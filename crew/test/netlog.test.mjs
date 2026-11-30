// Tests for the hourly net log: counts, failure reasons, cached weather, windows and the totals property.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { computeNetLog, failureReason, parseNetLog, renderSummary, writeNetLog, MODE_BUDGETS, DEFAULT_BUDGET, DEFAULT_MODE, budgetForMode } from "../src/netlog.mjs";
import { existsSync } from "node:fs";
import { TEMPLATES, makeRow, toJsonl } from "../src/traffic.mjs";

const T0 = Date.parse("2026-11-29T10:00:00Z");
const LINES = { WX: "WX:97035", POS: "POS:W1AW", EMAIL: "EMAIL:a@b.c:S:B", MSG: "MSG:W1AW:HI", HFAsk: "HFAsk:Q", UNKNOWN: "HELLO" };

const row = (i, template, reply, extra = {}) =>
  makeRow({ time: T0 + i * 1000, file: `W1AW-${i}.txt`, line: LINES[template], reply, ...extra });

test("counts templates, ghosts, cached weather and the top failure", () => {
  const rows = [
    row(0, "WX", "CACHED 3H: Portland 61F W1AW"),
    row(1, "WX", "Portland 60F W1AW"),
    row(2, "WX", "ERR:BAD ZIP KEY:WX:97035 W1AW"),
    row(3, "POS", "ERR:BAD ZIP KEY:WX:97035 W1AW"),
    row(4, "MSG", "ERR:NO MAILBOX KEY:MSG:W1AW:HI W1AW"),
    row(5, "HFAsk", "x".repeat(300), { rejected: false }),
  ];
  const replies = new Map([
    [rows[0].file, "CACHED 3H: Portland 61F W1AW"],
    [rows[1].file, "Portland 60F W1AW"],
    [rows[2].file, "ERR:BAD ZIP KEY:WX:97035 W1AW"],
    [rows[3].file, "ERR:BAD ZIP KEY:WX:97035 W1AW"],
    [rows[4].file, "ERR:NO MAILBOX KEY:MSG:W1AW:HI W1AW"],
  ]);
  const e = computeNetLog({ rows, replies, from: T0, to: T0 + 3_600_000, budget: 256 });
  assert.equal(e.total, 6);
  assert.deepEqual({ WX: e.byTemplate.WX, POS: e.byTemplate.POS, MSG: e.byTemplate.MSG, HFAsk: e.byTemplate.HFAsk }, { WX: 3, POS: 1, MSG: 1, HFAsk: 1 });
  assert.equal(e.ok, 3);
  assert.equal(e.ghosts, 3);
  assert.equal(e.cached, 1);
  assert.equal(e.ghostRatePct, 50);
  assert.deepEqual(e.topFailure, { reason: "BAD ZIP", count: 2 });
  assert.equal(e.overBudget, 1);
  assert.equal(e.maxBytes, 300);
});

test("an empty window gives zeros and no top failure", () => {
  const e = computeNetLog({ rows: [], from: T0, to: T0 + 1000 });
  assert.equal(e.total, 0);
  assert.equal(e.ghostRatePct, 0);
  assert.equal(e.budgetUsePct, 0);
  assert.equal(e.topFailure, null);
});

test("failureReason reads the ERR text and falls back to UNKNOWN", () => {
  assert.equal(failureReason("ERR:BAD ZIP KEY:WX:97035 N0CALL"), "BAD ZIP");
  assert.equal(failureReason("ERR:SEPARATOR"), "SEPARATOR");
  assert.equal(failureReason(undefined), "UNKNOWN");
  assert.equal(failureReason("fine"), "UNKNOWN");
});

test("the summary text carries the same numbers as the entry", () => {
  const rows = [row(0, "WX", "ERR:BAD ZIP KEY:WX:97035 W1AW"), row(1, "WX", "ok W1AW")];
  const e = computeNetLog({ rows, replies: new Map([[rows[0].file, "ERR:BAD ZIP KEY:WX:97035 W1AW"]]), from: T0, to: T0 + 5000 });
  const text = renderSummary(e);
  assert.match(text, /Messages: 2 \(WX 2\)/);
  assert.match(text, /Ghost-line rate 50%/);
  assert.match(text, /Top failure: BAD ZIP \(1\)/);
  assert.match(text, /nothing transmitted on air/);
});

const rowArb = fc.record({
  template: fc.constantFrom(...TEMPLATES, "UNKNOWN"),
  kind: fc.constantFrom("ok", "cached", "ghost", "rejected"),
  reason: fc.constantFrom("BAD ZIP", "SEPARATOR", "NO MAILBOX", "TOO LONG"),
  pad: fc.integer({ min: 0, max: 400 }),
});

test("KG-5: property: totals equal the sum of their parts", () => {
  fc.assert(
    fc.property(fc.array(rowArb, { maxLength: 60 }), fc.integer({ min: 1, max: 4096 }), (specs, budget) => {
      const replies = new Map();
      const rows = specs.map((s, i) => {
        let reply;
        if (s.kind === "ok") reply = "a".repeat(s.pad + 1);
        else if (s.kind === "cached") reply = `CACHED 2H: ${"a".repeat(s.pad)}`;
        else reply = `ERR:${s.reason} KEY:WX:97035 W1AW`;
        const r = row(i, s.template, reply, { rejected: s.kind === "rejected" });
        replies.set(r.file, reply);
        return r;
      });
      const e = computeNetLog({ rows, replies, from: T0, to: T0 + 3_600_000, budget });
      const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
      assert.equal(sum(e.byTemplate), e.total);
      assert.equal(e.ok + e.ghosts + e.rejected, e.total);
      assert.equal(sum(e.failures), e.ghosts + e.rejected);
      assert.equal(e.bytes, rows.reduce((a, r) => a + r.bytes, 0));
      assert.ok(e.cached <= e.ok);
      assert.ok(e.overBudget <= e.total);
      assert.ok(e.maxBytes <= e.bytes || e.total === 0);
      if (e.topFailure) assert.equal(e.topFailure.count, Math.max(...Object.values(e.failures)));
      else assert.equal(e.ghosts + e.rejected, 0);
    }),
  );
});

test("KG-5: writeNetLog writes windows that do not overlap or skip rows", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-netlog-"));
  const data = dir;
  const outbox = join(dir, "outbox");
  await mkdir(outbox);
  const a = row(0, "WX", "CACHED 1H: Salem 55F W1AW");
  const b = row(1, "POS", "ERR:BAD CALL KEY:POS:W1AW W1AW");
  await writeFile(join(outbox, a.file), "CACHED 1H: Salem 55F W1AW\n");
  await writeFile(join(outbox, b.file), "ERR:BAD CALL KEY:POS:W1AW W1AW\n");
  await writeFile(join(data, "traffic.jsonl"), toJsonl(a) + toJsonl(b));

  const first = await writeNetLog({ data, outbox, now: T0 + 60_000 });
  assert.equal(first.written, true);
  assert.equal(first.total, 2);
  assert.equal((await writeNetLog({ data, outbox, now: T0 + 120_000 })).written, false, "no new rows, no entry");

  const c = row(200, "MSG", "ok W1AW");
  await writeFile(join(data, "traffic.jsonl"), toJsonl(a) + toJsonl(b) + toJsonl(c));
  const second = await writeNetLog({ data, outbox, now: T0 + 3_600_000 });
  assert.equal(second.total, 1, "the first two rows are not counted again");

  const entries = parseNetLog(await readFile(join(data, "net-log.jsonl"), "utf8"));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].to, entries[1].from);
  assert.equal(entries[0].cached, 1);
  assert.deepEqual(entries[0].topFailure, { reason: "BAD CALL", count: 1 });
  assert.match(await readFile(join(data, "net-log.txt"), "utf8"), /Messages: 1 \(MSG 1\)/);
});

test("parseNetLog skips torn lines", () => {
  const good = JSON.stringify({ total: 1, to: "2026-11-29T10:00:00.000Z" });
  assert.equal(parseNetLog(`${good}\n{"total":\nnot json\n`).length, 1);
});

test("failureReason drops the trailing callsign and the EXERCISE marker so counts group", () => {
  assert.equal(failureReason("ERR:PART97:NO BUSINESS TRAFFIC N0CALL"), "PART97:NO BUSINESS TRAFFIC");
  assert.equal(failureReason("ERR:PART97:NO BUSINESS TRAFFIC EXERCISE N0CALL"), "PART97:NO BUSINESS TRAFFIC");
  assert.equal(failureReason("ERR:BAD ZIP EXERCISE KEY:WX:1 N0CALL"), "BAD ZIP");
  assert.equal(failureReason("ERR:BAD ZIP KEY:WX:1 N0CALL"), "BAD ZIP");
  assert.equal(failureReason("ERR:NO SOURCE"), "NO SOURCE"); // a word without a digit is not a callsign
});

test("the same failure with and without drill and callsign counts as one reason", () => {
  fc.assert(
    fc.property(fc.constantFrom("BAD ZIP", "NO MAILBOX", "TX CUT"), fc.constantFrom("N0CALL", "W1AW", "K7ABC"), fc.boolean(), (reason, call, exercise) => {
      const ex = exercise ? " EXERCISE" : "";
      assert.equal(failureReason(`ERR:${reason}${ex} KEY:WX:1 ${call}`), reason);
      assert.equal(failureReason(`ERR:${reason}${ex} ${call}`), reason);
    }),
  );
});

// Runs in the monorepo only: a standalone checkout of crew/ has no ../../src/budget.ts to compare against.
const gatewayBudget = new URL("../../src/budget.ts", import.meta.url);
test("net-log budget table equals the gateway's table in src/budget.ts", { skip: !existsSync(gatewayBudget) && "src/budget.ts is not next to crew/" }, async () => {
  const { BUDGETS, DEFAULT_MODE: GATEWAY_DEFAULT_MODE } = await import(gatewayBudget.href);
  assert.deepEqual(MODE_BUDGETS, BUDGETS);
  assert.equal(DEFAULT_MODE, GATEWAY_DEFAULT_MODE);
  assert.equal(DEFAULT_BUDGET, BUDGETS[GATEWAY_DEFAULT_MODE]);
});

test("budgetForMode reads QSOLINK_MODE values and falls back to the default for anything else", () => {
  for (const [mode, bytes] of Object.entries(MODE_BUDGETS)) assert.equal(budgetForMode(mode), bytes);
  for (const bad of [undefined, "", "toString", "__proto__", "HF300", "nope"]) assert.equal(budgetForMode(bad), DEFAULT_BUDGET);
});
