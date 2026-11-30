// Tests for the traffic row format, callsign and ghost-line parsing, and jsonl handling.
import { test } from "node:test";
import assert from "node:assert/strict";
import { callsignFromFile, ghostLine, isValidRow, makeRow, parseJsonl, ROW_FIELDS, rowProblems, templateOf, toJsonl } from "../src/traffic.mjs";

const T = Date.parse("2026-11-28T12:00:00Z");

test("template is read from the line head, case-insensitive, else UNKNOWN", () => {
  assert.equal(templateOf("WX:97035"), "WX");
  assert.equal(templateOf("hfask:why"), "HFAsk");
  assert.equal(templateOf("EMAIL:a@b.org:S:B"), "EMAIL");
  assert.equal(templateOf("hello"), "UNKNOWN");
  assert.equal(templateOf(""), "UNKNOWN");
});

test("operator callsign comes from the file name", () => {
  assert.equal(callsignFromFile("W1AW.txt"), "W1AW");
  assert.equal(callsignFromFile("w1aw-7_0930.txt"), "W1AW");
  assert.equal(callsignFromFile("K7ABC_20261128.txt"), "K7ABC");
  assert.equal(callsignFromFile("note.txt"), "UNKNOWN");
  assert.equal(callsignFromFile("W1AWX123.txt"), "UNKNOWN");
});

test("KG-3: an ok row has exactly the documented fields and a null ghost", () => {
  const row = makeRow({ time: T, file: "W1AW.txt", line: "WX:97035", reply: "PDX 54F CLR N0CALL" });
  assert.deepEqual(Object.keys(row).sort(), [...ROW_FIELDS].sort());
  assert.deepEqual(row, { time: "2026-11-28T12:00:00.000Z", callsign: "W1AW", template: "WX", bytes: 18, lineBytes: 8, ghost: null, status: "ok", file: "W1AW.txt" });
  assert.ok(isValidRow(row));
});

test("bytes are UTF-8 bytes, not characters", () => {
  const row = makeRow({ time: T, file: "W1AW.txt", line: "HFAsk:Q", reply: "5°F N0CALL" });
  assert.equal(row.bytes, 11);
});

test("a ghost reply gives status ghost and the next line to key", () => {
  const row = makeRow({ time: T, file: "W1AW.txt", line: "wx:97035", reply: "ERR:CASE KEY:WX:97035 N0CALL" });
  assert.equal(row.status, "ghost");
  assert.equal(row.ghost, "WX:97035");
  assert.equal(row.template, "WX");
  assert.ok(isValidRow(row));
});

test("nextLine from the gateway wins over parsing the reply", () => {
  assert.equal(ghostLine("ERR:X KEY:WX:97035 N0CALL", "POS:W1AW"), "POS:W1AW");
  assert.equal(ghostLine("ERR:PART97:NO BUSINESS TRAFFIC N0CALL", null), "ERR:PART97:NO BUSINESS TRAFFIC N0CALL");
});

test("rowProblems names each defect", () => {
  const good = makeRow({ time: T, file: "W1AW.txt", line: "WX:97035", reply: "ok N0CALL" });
  assert.deepEqual(rowProblems({ ...good, extra: 1 }), ["unknown field extra"]);
  const { bytes, ...noBytes } = good;
  assert.deepEqual(rowProblems(noBytes), ["missing bytes"]);
  assert.match(rowProblems({ ...good, bytes: -1 })[0], /bytes/);
  assert.match(rowProblems({ ...good, status: "ghost" })[0], /ghost must be null/);
  assert.match(rowProblems({ ...good, time: "yesterday" })[0], /ISO/);
  assert.deepEqual(rowProblems(null), ["not an object"]);
});

test("jsonl round trips and skips torn or invalid lines", () => {
  const a = makeRow({ time: T, file: "W1AW.txt", line: "WX:97035", reply: "ok N0CALL" });
  const b = makeRow({ time: T + 1000, file: "K7ABC.txt", line: "bad", reply: "ERR:NO TEMPLATE KEY:WX:97035 N0CALL" });
  const text = toJsonl(a) + '{"time":"torn\n' + "not json\n" + toJsonl({ foo: 1 }) + toJsonl(b);
  assert.deepEqual(parseJsonl(text), [a, b]);
  assert.ok(toJsonl(a).endsWith("\n") && !toJsonl(a).slice(0, -1).includes("\n"));
});

test("summarize counts templates, ghosts and the mean reply size", async () => {
  const { summarize } = await import("../src/traffic.mjs");
  const t = Date.parse("2026-11-28T12:00:00Z");
  const rows = [
    makeRow({ time: t, file: "W1AW.txt", line: "WX:97035", reply: "x".repeat(100) }),
    makeRow({ time: t, file: "W1AW.txt", line: "POS:K7ABC", reply: "ERR:BAD KEY:POS:K7ABC W1AW" }),
  ];
  const s = summarize(rows);
  assert.deepEqual([s.total, s.ghosts, s.avgBytes, s.byTemplate.WX, s.byTemplate.POS], [2, 1, 63, 1, 1]);
  assert.deepEqual(summarize([]), { total: 0, ghosts: 0, avgBytes: 0, byTemplate: { WX: 0, POS: 0, EMAIL: 0, MSG: 0, HFAsk: 0, UNKNOWN: 0 } });
});
