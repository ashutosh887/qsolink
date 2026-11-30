// Tests for the Winlink B2F export: header fields, Mid, Body length, CRLF, ICS-213 fields, exercise subject, GET /api/export/winlink.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import fc from "fast-check";
import { b2fDate, exportAllowed, exportWinlink, formatMessage, messageMid, readStored, type StoredMessage } from "../src/winlink.ts";
import { MESSAGE_MARK } from "../src/drill.ts";
import { createServer } from "../src/server.ts";

const msg = (o: Partial<StoredMessage> = {}): StoredMessage =>
  ({ id: "M1", to: "W1AW", text: "BRIDGE OUT", via: "N0CALL", at: "2026-11-28T15:30:12.000Z", ...o });

// Splits one exported message into its header lines and body, and checks the B2F framing on the way.
function split(out: string) {
  const end = out.indexOf("\r\n\r\n");
  assert.ok(end > 0);
  const header = out.slice(0, end).split("\r\n");
  const len = Number(header.find((h) => h.startsWith("Body: "))!.slice(6));
  const body = out.slice(end + 4, end + 4 + len);
  assert.equal(out.slice(end + 4 + len), "\r\n", "body is followed by exactly one CRLF");
  return { header, body };
}

test("a plain message has the B2F header in order with Mid first", () => {
  const { header, body } = split(formatMessage(msg()));
  assert.equal(header[0], `Mid: ${messageMid(msg())}`);
  assert.deepEqual(header.slice(1, 8), [
    "Date: 2026/11/28 15:30", "Type: Private", "From: N0CALL", "To: W1AW", "Subject: QSOLINK MSG M1", "Mbo: N0CALL", "Body: 10",
  ]);
  assert.equal(body, "BRIDGE OUT");
});

test("Mid is 12 characters of A-Z0-9 and the same for the same message", () => {
  fc.assert(fc.property(fc.string(), fc.string(), fc.string(), (id, to, at) => {
    const a = messageMid({ id, to, at });
    assert.match(a, /^[A-Z0-9]{12}$/);
    assert.equal(messageMid({ id, to, at }), a);
  }));
  assert.notEqual(messageMid(msg()), messageMid(msg({ id: "M2" })));
});

test("an ICS-213 radiogram lists its fields in the body and its precedence in the subject", () => {
  const text = "ICS213 NR3 EMERGENCY TO:W1AW FM:N0CALL DT:281530Z SUBJ:SHELTER STATUS MSG:BRIDGE OUT ON ROUTE 9";
  const { header, body } = split(formatMessage(msg({ text })));
  assert.ok(header.includes("Subject: [EMERGENCY] SHELTER STATUS"));
  assert.equal(body, [
    "ICS-213 GENERAL MESSAGE", "NR: 3", "PRECEDENCE: EMERGENCY", "TO: W1AW", "FROM: N0CALL", "DATE/TIME: 281530Z",
    "SUBJECT: SHELTER STATUS", "", "MESSAGE:", "BRIDGE OUT ON ROUTE 9",
  ].join("\r\n"));
});

test("a drill message is marked EXERCISE in the subject", () => {
  const { header } = split(formatMessage(msg({ text: `${MESSAGE_MARK} ALL SAFE` })));
  assert.ok(header.includes("Subject: EXERCISE - QSOLINK MSG M1"));
});

test("property: any message gives ASCII headers, CRLF-only line ends, a Body: byte length that matches, and a non-empty body", () => {
  const str = fc.string({ unit: "binary", maxLength: 300 });
  fc.assert(fc.property(str, str, str, str, str, (id, to, text, via, at) => {
    const out = formatMessage({ id, to, text, via, at });
    const { header, body } = split(out);
    for (const h of header) assert.match(h, /^[\x20-\x7E]+$/);
    assert.ok(header.find((h) => h.startsWith("Subject: "))!.length - 9 <= 128);
    assert.ok(body.length > 0);
    assert.equal(Buffer.byteLength(body, "utf8"), body.length, "body is ASCII, so bytes equal characters");
    assert.ok(!/\r(?!\n)|(?<!\r)\n/.test(out), "every line break is CRLF");
    assert.ok(!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(out), "no control characters");
  }), { numRuns: 300 });
});

test("dates are UTC in YYYY/MM/DD HH:MM and a bad date still exports", () => {
  assert.equal(b2fDate("2026-01-02T03:04:59Z"), "2026/01/02 03:04");
  assert.equal(b2fDate("nonsense"), "1970/01/01 00:00");
});

test("readStored skips bad lines, and the export separates messages or returns one by id", () => {
  const file = join(mkdtempSync(join(tmpdir(), "qswl-")), "mailbox.jsonl");
  writeFileSync(file, [JSON.stringify(msg()), "not json", "null", JSON.stringify({ id: 5 }), JSON.stringify(msg({ id: "M2", text: "HI" }))].join("\n"));
  const all = readStored(file);
  assert.deepEqual(all.map((m) => m.id), ["M1", "M2"]);
  const out = exportWinlink(all, "N0CALL");
  assert.match(out, /^----- QSOLINK WINLINK EXPORT: MESSAGE 1 OF 2, SPLIT HERE -----\r\nMid: /);
  assert.match(out, /\r\n----- QSOLINK WINLINK EXPORT: MESSAGE 2 OF 2, SPLIT HERE -----\r\nMid: /);
  assert.equal(exportWinlink(all, "N0CALL", "M2"), formatMessage(all[1], "N0CALL"));
  assert.equal(exportWinlink(all, "N0CALL", "M9"), "");
  assert.deepEqual(readStored(join(file, "..", "missing.jsonl")), []);
});

test("the export is refused on Vercel, through a proxy, on a foreign Host and without the token when one is set", () => {
  const local = { host: "127.0.0.1:8787" };
  assert.equal(exportAllowed("127.0.0.1", local, {}), true);
  assert.equal(exportAllowed("::1", { host: "localhost" }, {}), true);
  assert.equal(exportAllowed("10.0.0.5", local, {}), false);
  assert.equal(exportAllowed("127.0.0.1", { ...local, "x-forwarded-for": "203.0.113.9" }, {}), false);
  assert.equal(exportAllowed("127.0.0.1", { ...local, forwarded: "for=203.0.113.9" }, {}), false);
  assert.equal(exportAllowed("127.0.0.1", { host: "evil.example:8787" }, {}), false);
  assert.equal(exportAllowed("127.0.0.1", {}, {}), false);
  const env = { QSOLINK_EXPORT_TOKEN: "s3cret" };
  assert.equal(exportAllowed("10.0.0.5", { authorization: "Bearer s3cret" }, env), true);
  assert.equal(exportAllowed("10.0.0.5", { authorization: "Bearer wrong!" }, env), false);
  assert.equal(exportAllowed("127.0.0.1", local, env), false);
  assert.equal(exportAllowed("127.0.0.1", local, { VERCEL: "1" }), false);
});

test("ICS-213 text that holds MSG: keeps it in the message", () => {
  const { body } = split(formatMessage(msg({ text: "ICS213 NR1 ROUTINE TO:W1AW FM:N0CALL MSG:CALL BACK MSG: 2 AT 1800" })));
  assert.ok(body.endsWith("MESSAGE:\r\nCALL BACK MSG: 2 AT 1800"));
});

test("GET /api/export/winlink serves the mailbox as text and 404s without one", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "qswl-")), "mailbox.jsonl");
  writeFileSync(file, JSON.stringify(msg()) + "\n");
  const s = createServer({ callsign: "N0CALL", mailbox: file, radio: null, agent: async () => null });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as AddressInfo;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/export/winlink`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type") ?? "", /^text\/plain/);
    const text = await r.text();
    assert.match(text, /Mid: [A-Z0-9]{12}\r\nDate: 2026\/11\/28 15:30\r\nType: Private\r\n/);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/export/winlink?id=M1`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/export/winlink?id=M7`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/export/winlink`, { method: "POST" })).status, 405);
    const head = await fetch(`http://127.0.0.1:${port}/api/export/winlink`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/export/winlink`, { headers: { "x-forwarded-for": "203.0.113.9" } })).status, 403);
  } finally {
    s.close();
  }
});
