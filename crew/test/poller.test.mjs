// Tests for the poller against a fake gateway: replies, retries, rejects and crash recovery.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callGateway, gatewayNotice, lineFrom, outboxName, pollOnce } from "../src/poller.mjs";
import fc from "fast-check";
import { parseJsonl } from "../src/traffic.mjs";

const NOW = Date.parse("2026-11-28T12:00:00Z");

async function setup(files = {}) {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-crew-"));
  const d = { inbox: join(dir, "inbox"), outbox: join(dir, "outbox"), data: join(dir, "data") };
  await mkdir(d.inbox, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(d.inbox, name), text);
    await utimes(join(d.inbox, name), NOW / 1000, NOW / 1000); // pin mtime to the fake clock
  }
  return { ...d, now: () => NOW + 60_000, minAgeMs: 0 };
}

// A fake gateway: answers by template, records every call.
function gateway(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, line: body.line, method: init.method });
    const out = await handler(body.line);
    return new Response(JSON.stringify(out.body), { status: out.status ?? 200 });
  };
  return { fetchImpl, calls };
}

const okReply = (line) => ({ body: { reply: `OK ${line} N0CALL`, ghost: false, nextLine: null } });

test("lineFrom takes the first non-empty line", () => {
  assert.equal(lineFrom("\n  WX:97035 \r\nignored\n"), "WX:97035");
  assert.equal(lineFrom(""), "");
});

test("KG-1: a new line is posted to <url>/api/key and the reply lands in outbox, traffic and done", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035\n" });
  const g = gateway((l) => okReply(l));
  const r = await pollOnce({ ...o, url: "http://gw.test:8787/", fetchImpl: g.fetchImpl });
  assert.deepEqual(g.calls, [{ url: "http://gw.test:8787/api/key", line: "WX:97035", method: "POST" }]);
  assert.equal(r.processed, 1);
  const out = outboxName("W1AW.txt", NOW);
  assert.equal(await readFile(join(o.outbox, out), "utf8"), "OK WX:97035 N0CALL\n");
  assert.equal(r.rows[0].file, out);
  assert.deepEqual(await readdir(join(o.inbox, "done")), ["W1AW.txt"]);
  const rows = parseJsonl(await readFile(join(o.data, "traffic.jsonl"), "utf8"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].callsign, "W1AW");
  assert.equal(rows[0].template, "WX");
  assert.equal(rows[0].bytes, 18);
  assert.equal(rows[0].ghost, null);
  assert.equal(rows[0].time, "2026-11-28T12:01:00.000Z");
});

test("a ghost reply is recorded with the next line to key", async () => {
  const o = await setup({ "K7ABC.txt": "wx:97035" });
  const g = gateway(() => ({ body: { reply: "ERR:CASE KEY:WX:97035 N0CALL", ghost: true, nextLine: "WX:97035" } }));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.equal(r.rows[0].status, "ghost");
  assert.equal(r.rows[0].ghost, "WX:97035");
});

test("KG-4: files are handled once: a second poll makes no gateway call", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  const g = gateway((l) => okReply(l));
  await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  const again = await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.equal(g.calls.length, 1);
  assert.equal(again.processed, 0);
});

test("only .txt files are picked up, in name order", async () => {
  const o = await setup({ "B.txt": "WX:1", "A1.txt": "WX:2", "notes.md": "WX:3" });
  const g = gateway((l) => okReply(l));
  await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.deepEqual(g.calls.map((c) => c.line), ["WX:2", "WX:1"]);
});

test("KG-2: unreachable gateway leaves files in inbox, writes nothing, and reports the error", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  const fetchImpl = async () => { throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }); };
  const r = await pollOnce({ ...o, fetchImpl });
  assert.equal(r.processed, 0);
  assert.match(r.error, /ECONNREFUSED/);
  assert.deepEqual(await readdir(o.inbox), ["W1AW.txt", "done"]);
  assert.deepEqual(await readdir(o.outbox).catch(() => []), []);
  const status = JSON.parse(await readFile(join(o.data, "status.json"), "utf8"));
  assert.equal(status.ok, false);
  assert.equal(status.pending, 1);
});

test("a 429 stops the run and keeps the remaining files", async () => {
  const o = await setup({ "A1.txt": "WX:1", "A2.txt": "WX:2", "A3.txt": "WX:3" });
  let n = 0;
  const g = gateway((l) => (++n === 2 ? { status: 429, body: { error: "rate limit" } } : okReply(l)));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.equal(r.processed, 1);
  assert.equal(r.pending, 2);
  assert.match(r.error, /429/);
});

test("max limits the files handled per run", async () => {
  const o = await setup({ "A1.txt": "WX:1", "A2.txt": "WX:2", "A3.txt": "WX:3" });
  const g = gateway((l) => okReply(l));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, max: 2 });
  assert.equal(r.processed, 2);
  assert.equal(r.pending, 1);
});

test("a 4xx rejection becomes a ghost reply ending with the station callsign", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  const g = gateway(() => ({ status: 400, body: { error: "bad JSON" } }));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, callsign: "K1TEST" });
  assert.equal(r.rows[0].status, "rejected");
  assert.equal(await readFile(join(o.outbox, outboxName("W1AW.txt", NOW)), "utf8"), "ERR:REJECTED KEY:WX:97035 K1TEST\n");
});

test("a line over 300 chars never reaches the gateway", async () => {
  const o = await setup({ "W1AW.txt": "HFAsk:" + "x".repeat(300) });
  const g = gateway((l) => okReply(l));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, callsign: "K1TEST" });
  assert.equal(g.calls.length, 0);
  assert.equal(r.rows[0].status, "rejected");
  assert.ok((await readFile(join(o.outbox, outboxName("W1AW.txt", NOW)), "utf8")).trimEnd().endsWith("K1TEST"));
});

test("a file younger than minAgeMs is skipped as still being written", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  const g = gateway((l) => okReply(l));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, now: () => NOW + 500, minAgeMs: 60_000 });
  assert.equal(r.processed, 0);
  assert.equal(g.calls.length, 0);
});

test("an outbox file left by a crash is not answered twice", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  await mkdir(o.outbox, { recursive: true });
  await writeFile(join(o.outbox, outboxName("W1AW.txt", NOW)), "already N0CALL\n");
  const g = gateway((l) => okReply(l));
  await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.equal(g.calls.length, 0);
  assert.deepEqual(await readdir(join(o.inbox, "done")), ["W1AW.txt"]);
  assert.equal(await readFile(join(o.data, "traffic.jsonl"), "utf8").catch(() => ""), "");
});

test("callGateway treats a 5xx or a reply-less body as retry", async () => {
  const f5 = async () => new Response("{}", { status: 503 });
  assert.equal((await callGateway({ url: "http://x", line: "WX:1", fetchImpl: f5 })).kind, "retry");
  const f0 = async () => new Response("{}", { status: 200 });
  assert.equal((await callGateway({ url: "http://x", line: "WX:1", fetchImpl: f0 })).kind, "retry");
});

// A clock that moves forward each time the fake gateway is called, as a slow request would.
function slowGateway(clock, stepMs) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const { line } = JSON.parse(init.body);
    calls.push(line);
    clock.t += stepMs;
    return new Response(JSON.stringify({ reply: `OK ${line} N0CALL`, ghost: false, nextLine: null }), { status: 200 });
  };
  return { fetchImpl, calls };
}

test("a run stops starting requests when the time left cannot fit another one", async () => {
  const o = await setup({ "A1.txt": "WX:1", "A2.txt": "WX:2", "A3.txt": "WX:3" });
  const clock = { t: NOW + 60_000 };
  const g = slowGateway(clock, 60_000);
  const r = await pollOnce({ ...o, now: () => clock.t, fetchImpl: g.fetchImpl, timeoutMs: 100_000, deadline: NOW + 60_000 + 170_000 });
  // after one 60 s call, 110 s remain: a second 100 s request fits, a third (50 s left) does not
  assert.deepEqual(g.calls, ["WX:1", "WX:2"]);
  assert.equal(r.processed, 2);
  assert.equal(r.pending, 1);
  assert.equal(r.deferred, true);
  assert.equal(r.error, null);
  assert.deepEqual(await readdir(o.inbox), ["A3.txt", "done"]);
  const status = JSON.parse(await readFile(join(o.data, "status.json"), "utf8"));
  assert.equal(status.ok, true);
  assert.equal(status.pending, 1);
});

test("the deferred line is answered by the next run", async () => {
  const o = await setup({ "A1.txt": "WX:1", "A2.txt": "WX:2" });
  const clock = { t: NOW + 60_000 };
  const g = slowGateway(clock, 60_000);
  const first = await pollOnce({ ...o, now: () => clock.t, fetchImpl: g.fetchImpl, timeoutMs: 100_000, deadline: clock.t + 150_000 });
  assert.equal(first.processed, 1);
  assert.equal(first.deferred, true);
  const second = await pollOnce({ ...o, now: () => clock.t, fetchImpl: g.fetchImpl, timeoutMs: 100_000, deadline: clock.t + 150_000 });
  assert.equal(second.processed, 1);
  assert.equal(second.deferred, false);
  assert.deepEqual(g.calls, ["WX:1", "WX:2"]);
});

test("with no deadline every file up to max is handled", async () => {
  const o = await setup({ "A1.txt": "WX:1", "A2.txt": "WX:2" });
  const clock = { t: NOW + 60_000 };
  const g = slowGateway(clock, 1_000_000);
  const r = await pollOnce({ ...o, now: () => clock.t, fetchImpl: g.fetchImpl });
  assert.equal(r.processed, 2);
  assert.equal(r.deferred, false);
});

test("a request never starts when timeoutMs alone exceeds the budget", async () => {
  const o = await setup({ "A1.txt": "WX:1" });
  const g = gateway((l) => okReply(l));
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, timeoutMs: 150_000, deadline: NOW + 60_000 + 100_000 });
  assert.equal(g.calls.length, 0);
  assert.equal(r.deferred, true);
  assert.equal(r.pending, 1);
});

// Writes a line to the inbox under a reused name, with its own mtime, as an operator keying again would.
async function key(o, file, line, mtimeMs) {
  await writeFile(join(o.inbox, file), line);
  await utimes(join(o.inbox, file), mtimeMs / 1000, mtimeMs / 1000);
}

test("outboxName keeps the stem and differs for every mtime", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 2e12 }), fc.integer({ min: 1, max: 2e12 }), (a, b) => {
      assert.match(outboxName("W1AW-7_0930.txt", a), /^W1AW-7_0930-\d+\.txt$/);
      assert.equal(outboxName("W1AW.txt", a) === outboxName("W1AW.txt", b), a === b);
    }),
  );
});

test("the same inbox name keyed again gets its own gateway call, traffic row and reply", async () => {
  const o = await setup();
  const g = gateway((l) => okReply(l));
  const lines = ["WX:97035", "HFAsk:WHERE IS SHELTER", "POS:W1AW"];
  for (const [i, line] of lines.entries()) {
    await key(o, "W1AW.txt", line, NOW + i * 120_000);
    const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, now: () => NOW + i * 120_000 + 60_000 });
    assert.equal(r.processed, 1, `line ${i + 1} was processed`);
  }
  assert.deepEqual(g.calls.map((c) => c.line), lines);
  const rows = parseJsonl(await readFile(join(o.data, "traffic.jsonl"), "utf8"));
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map((r) => r.file)).size, 3);
  assert.ok(rows.every((r) => r.callsign === "W1AW"));
  const replies = await Promise.all(rows.map((r) => readFile(join(o.outbox, r.file), "utf8")));
  assert.deepEqual(replies, lines.map((l) => `OK ${l} N0CALL\n`));
  assert.equal((await readdir(join(o.inbox, "done"))).length, 3);
});

test("a crash after the outbox write still skips the line when the name is reused later", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  await mkdir(o.outbox, { recursive: true });
  await writeFile(join(o.outbox, outboxName("W1AW.txt", NOW)), "old N0CALL\n");
  const g = gateway((l) => okReply(l));
  await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.equal(g.calls.length, 0);
  await key(o, "W1AW.txt", "WX:97035", NOW + 300_000); // the operator keys the same name again
  const r = await pollOnce({ ...o, fetchImpl: g.fetchImpl, now: () => NOW + 400_000 });
  assert.equal(r.processed, 1);
  assert.equal(g.calls.length, 1);
});

test("gatewayNotice reports down once, nothing while it stays down, and recovered once", async () => {
  const o = await setup();
  const seq = [true, true, true, false, false, true, false];
  const got = [];
  for (const failed of seq) got.push(await gatewayNotice(o.data, failed));
  assert.deepEqual(got, ["down", null, null, "recovered", null, "down", "recovered"]);
});

test("pollOnce carries the notice: down on the first failed poll only, recovered on the next good one", async () => {
  const o = await setup({ "W1AW.txt": "WX:97035" });
  const dead = async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); };
  const g = gateway((l) => okReply(l));
  const a = await pollOnce({ ...o, fetchImpl: dead });
  const b = await pollOnce({ ...o, fetchImpl: dead });
  const c = await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  const d = await pollOnce({ ...o, fetchImpl: g.fetchImpl });
  assert.deepEqual([a.notice, b.notice, c.notice, d.notice], ["down", null, "recovered", null]);
  assert.equal(c.processed, 1);
});
