// Tests for the after-action report: counts, escaping, line length, callsign ending, and GET /api/report.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import fc from "fast-check";
import { MAX_REPORT_LINE, buildReport, clean } from "../src/report.ts";
import { createServer } from "../src/server.ts";
import { byteLength } from "../src/budget.ts";

const row = (o: Record<string, unknown>) => ({
  time: "2026-11-28T15:30:00.000Z", callsign: "W1AW", template: "WX", bytes: 100, lineBytes: 8, ghost: null, status: "ok", file: "W1AW.txt", ...o,
});

test("counts templates, outcomes and budget fit", () => {
  const out = buildReport({
    rows: [row({}), row({ template: "MSG", bytes: 300, status: "ghost", ghost: "MSG:W1AW:HI" }), row({ template: "EMAIL", status: "rejected", ghost: "ERR:PART97:NO BUSINESS TRAFFIC" })],
    messages: [], callsign: "N0CALL", now: new Date("2026-11-28T16:00:00Z"),
  });
  assert.match(out, /- Lines handled: 3/);
  assert.match(out, /- WX: 1/);
  assert.match(out, /- Answered: 1/);
  assert.match(out, /- Ghost-line rate: 66\.7%/);
  assert.match(out, /- Part 97 refusals: 1/);
  assert.match(out, /- Replies within budget: 2 of 3 \(66\.7%\)/);
  assert.ok(out.endsWith("73 DE N0CALL"));
});

test("lists ICS-213 header fields and not the message body", () => {
  const text = "ICS213 NR3 EMERGENCY TO:W1AW FM:N0CALL DT:281530Z MSG:SECRET BODY TEXT";
  const out = buildReport({ rows: [], messages: [{ id: "M3", to: "W1AW", text, via: "N0CALL", at: "2026-11-28T15:30:00Z" }, { id: "M4", text: "plain" }], callsign: "N0CALL" });
  assert.match(out, /- M3 NR3 EMERGENCY to W1AW from N0CALL 281530Z \(16 body bytes\)/);
  assert.ok(!out.includes("SECRET"));
  assert.ok(!out.includes("M4"));
});

test("an empty log still reports and ends with the callsign", () => {
  const out = buildReport({ rows: [], messages: [], callsign: "K7ABC" });
  assert.match(out, /- None stored/);
  assert.ok(out.endsWith("73 DE K7ABC"));
});

test("markup in logged values is stripped", () => {
  assert.equal(clean("<script>alert(1)</script> [x](y) `z` |"), "script alert 1 /script x y z");
  const out = buildReport({ rows: [], messages: [{ id: "<b>M1", text: "ICS213 NR1 ROUTINE TO:<img> FM:A DT:1 MSG:x" }], callsign: "N0CALL" });
  assert.ok(!/[<>`|]/.test(out));
});

test("business wording in a stored header is withheld", () => {
  const out = buildReport({ rows: [], messages: [{ id: "M1", text: "ICS213 NR1 ROUTINE TO:invoice FM:A DT:1 MSG:x" }], callsign: "N0CALL" });
  assert.match(out, /- M1 withheld/);
});

test("property: never throws, lines stay short, ends with the callsign", () => {
  fc.assert(fc.property(
    fc.array(fc.anything(), { maxLength: 30 }), fc.array(fc.anything(), { maxLength: 30 }), fc.string(),
    (rows, messages, callsign) => {
      const out = buildReport({ rows, messages, callsign });
      for (const l of out.split("\n")) assert.ok(byteLength(l) <= MAX_REPORT_LINE);
      assert.match(out, /^73 DE \S+$/m);
      assert.ok(/73 DE \S+$/.test(out));
      assert.ok(!/[<>`|\\]/.test(out));
    },
  ), { numRuns: 300 });
});

test("property: long and odd text in real-shaped entries keeps the limits", () => {
  const text = fc.string({ unit: "binary", maxLength: 400 });
  fc.assert(fc.property(fc.array(fc.record({ template: text, status: text, ghost: text, bytes: fc.integer(), time: text }), { maxLength: 20 }), fc.array(fc.record({ id: text, text: fc.constant("ICS213 ").chain((p) => text.map((t) => p + t)), at: text }), { maxLength: 20 }), (rows, messages) => {
    const out = buildReport({ rows, messages, callsign: "N0CALL" });
    for (const l of out.split("\n")) assert.ok(byteLength(l) <= MAX_REPORT_LINE);
    assert.ok(out.endsWith("73 DE N0CALL"));
  }), { numRuns: 200 });
});

test("GET /api/report returns markdown from the files and refuses POST", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qsolink-report-"));
  const traffic = join(dir, "traffic.jsonl");
  const mailbox = join(dir, "mailbox.jsonl");
  writeFileSync(traffic, [JSON.stringify(row({})), "not json", JSON.stringify(row({ template: "POS" }))].join("\n") + "\n");
  writeFileSync(mailbox, JSON.stringify({ id: "M1", to: "W1AW", text: "ICS213 NR1 ROUTINE TO:W1AW FM:N0CALL DT:011200Z MSG:hello", via: "N0CALL", at: "2026-11-28T15:30:00Z" }) + "\n");
  const server: Server = createServer({ callsign: "N0CALL", trafficLog: traffic, mailbox, radio: null, adaption: null });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    const res = await fetch(`${base}/api/report`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /^text\/markdown/);
    const body = await res.text();
    assert.match(body, /- Lines handled: 2/);
    assert.match(body, /- M1 NR1 ROUTINE to W1AW from N0CALL 011200Z/);
    assert.ok(body.endsWith("73 DE N0CALL"));
    assert.equal((await fetch(`${base}/api/report`, { method: "POST" })).status, 405);
  } finally {
    server.close();
  }
});
