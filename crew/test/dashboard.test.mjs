// Tests for the dashboard server: API routes, static files and path safety.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, createHmac } from "node:crypto";
import { createDashboard } from "../src/dashboard-server.mjs";
import { makeRow, toJsonl } from "../src/traffic.mjs";

async function start(dataDir) {
  const server = createDashboard({ dataDir });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

test("traffic endpoint returns newest rows first and skips bad lines", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-dash-"));
  const t = Date.parse("2026-11-28T12:00:00Z");
  const rows = ["A1AA", "B2BB", "C3CC"].map((c, i) => makeRow({ time: t + i * 1000, file: `${c}.txt`, line: "WX:97035", reply: "ok N0CALL" }));
  await writeFile(join(dir, "traffic.jsonl"), rows.map(toJsonl).join("") + "garbage\n");
  const s = await start(dir);
  try {
    const body = await (await fetch(`${s.base}/api/traffic?limit=2`)).json();
    assert.deepEqual(body.rows.map((r) => r.callsign), ["C3CC", "B2BB"]);
    const prefixed = await (await fetch(`${s.base}/apps/qsolink-crew/api/traffic`)).json();
    assert.equal(prefixed.rows.length, 3);
    assert.equal(body.summary.total, 3);
    assert.equal(body.summary.byTemplate.WX, 3);
  } finally {
    await s.close();
  }
});

test("empty data gives no rows and a null status; health and page work", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-dash-"));
  const s = await start(dir);
  try {
    const empty = await (await fetch(`${s.base}/api/traffic`)).json();
    assert.deepEqual(empty.rows, []);
    assert.equal(empty.summary.total, 0);
    assert.equal(await (await fetch(`${s.base}/api/status`)).json(), null);
    assert.deepEqual(await (await fetch(`${s.base}/health`)).json(), { ok: true });
    const page = await fetch(`${s.base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /QSOLink traffic/);
    assert.equal((await fetch(`${s.base}/..%2Fpackage.json`)).status, 404);
    assert.equal((await fetch(`${s.base}/`, { method: "POST" })).status, 405);
  } finally {
    await s.close();
  }
});

test("net-log endpoint returns the latest entry, history and text", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-dash-"));
  const e = (n) => JSON.stringify({ total: n, to: `2026-11-29T1${n}:00:00.000Z`, from: "x" });
  await writeFile(join(dir, "net-log.jsonl"), `${e(1)}\n${e(2)}\ntorn{\n`);
  await writeFile(join(dir, "net-log.txt"), "summary\n");
  const s = await start(dir);
  try {
    const body = await (await fetch(`${s.base}/apps/qsolink-crew/api/net-log`)).json();
    assert.equal(body.latest.total, 2);
    assert.deepEqual(body.entries.map((x) => x.total), [2, 1]);
    assert.equal(body.text, "summary\n");
  } finally {
    await s.close();
  }
  const empty = await start(await mkdtemp(join(tmpdir(), "qsolink-dash-")));
  try {
    assert.deepEqual(await (await fetch(`${empty.base}/api/net-log`)).json(), { latest: null, entries: [], text: "" });
  } finally {
    await empty.close();
  }
});

test("with a proxy secret, unsigned requests get 401 and signed ones pass once", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-dash-"));
  const secret = "s3cret";
  const server = createDashboard({ dataDir: dir, proxySecret: secret });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const sign = (target, nonce, ts = Math.floor(Date.now() / 1000)) => ({
    "x-kirocrew-proxy-nonce": nonce,
    "x-kirocrew-proxy-v2": `${ts}:${createHmac("sha256", secret).update(`v2:${ts}:${nonce}:GET:${target}:${createHash("sha256").update("").digest("hex")}`).digest("hex")}`,
  });
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/api/status`)).status, 401);
    const headers = sign("/api/status", "a".repeat(32));
    assert.equal((await fetch(`${base}/api/status`, { headers })).status, 200);
    assert.equal((await fetch(`${base}/api/status`, { headers })).status, 401, "replayed nonce");
    assert.equal((await fetch(`${base}/api/status`, { headers: sign("/api/status", "b".repeat(32), 1000) })).status, 401, "stale timestamp");
    assert.equal((await fetch(`${base}/api/traffic`, { headers: sign("/api/status", "c".repeat(32)) })).status, 401, "wrong target");
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("a malformed percent escape is a 400, and icon.png has an image content type", async () => {
  const dir = await mkdtemp(join(tmpdir(), "qsolink-dash-"));
  const s = await start(dir);
  try {
    assert.equal((await fetch(`${s.base}/%E0%A4%A`)).status, 400);
    const icon = await fetch(`${s.base}/icon.png`);
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get("content-type"), "image/png");
  } finally {
    await s.close();
  }
});
