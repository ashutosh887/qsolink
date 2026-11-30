// Hardening tests for the server and the KISS path: report access, loopback bind, rate-limiter bounds, a dead TNC, keying control.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { createServer, slidingLimiter } from "../src/server.ts";
import { KissTransport, mayKey } from "../src/kiss.ts";
import { readReport } from "../src/report.ts";

const CS = "K1ABC";

function get(port: number, path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    }).on("error", reject);
  });
}

async function withServer<T>(opts: Parameters<typeof createServer>[0], fn: (port: number) => Promise<T>): Promise<T> {
  const s = createServer({ callsign: CS, adaption: null, radio: null, ...opts });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  try { return await fn((s.address() as AddressInfo).port); } finally { s.close(); }
}

test("/api/report answers the local operator and refuses a foreign Host and a forwarded request", async () => {
  await withServer({ trafficLog: join(mkdtempSync(join(tmpdir(), "qshard-")), "none.jsonl") }, async (port) => {
    assert.equal((await get(port, "/api/report")).status, 200);
    assert.equal((await get(port, "/api/report", { host: "evil.example" })).status, 403);
    assert.equal((await get(port, "/api/report", { "x-forwarded-for": "9.9.9.9" })).status, 403);
  });
});

test("/api/report is rate limited", async () => {
  await withServer({}, async (port) => {
    const codes: number[] = [];
    for (let i = 0; i < 14; i++) codes.push((await get(port, "/api/report")).status);
    assert.equal(codes.filter((c) => c === 429).length, 2, codes.join());
  });
});

test("the report reads only the tail of a large traffic log and ignores the cut first line", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qshard-"));
  const traffic = join(dir, "t.jsonl");
  const row = (i: number) => JSON.stringify({ template: "WX", status: "ok", bytes: 10, at: `r${i}`, pad: "p".repeat(1500) });
  writeFileSync(traffic, Array.from({ length: 3000 }, (_, i) => row(i)).join("\n") + "\n");
  const md = await readReport({ traffic, callsign: CS, limit: 5 });
  assert.match(md, /\b5\b/);
  assert.ok(md.endsWith(`73 DE ${CS}`));
});

test("the sliding limiter keeps each IP's list at the limit and the map bounded", () => {
  let t = 0;
  const limited = slidingLimiter(3, () => t);
  const results = Array.from({ length: 10 }, () => limited("a"));
  assert.deepEqual(results, [false, false, false, true, true, true, true, true, true, true]);
  t = 61_000;
  assert.equal(limited("a"), false);
  for (let i = 0; i < 20_000; i++) limited(`ip${i}`); // must not grow without bound or throw
  t = 200_000;
  assert.equal(limited("fresh"), false);
});

test("a dead TNC does not hold the HTTP reply and the frame queue stays bounded", async () => {
  const radio = new KissTransport({ port: 1, host: "10.255.255.1", callsign: CS, connectTimeoutMs: 3000, maxQueue: 2 });
  const errs: string[] = [];
  const log = console.error;
  console.error = (m: string) => { errs.push(String(m)); };
  try {
    await withServer({ agent: async () => "Sunny", radio, radioGraceMs: 100, rateLimit: 1000, dropRate: 0, fadeRate: 0 }, async (port) => {
      const t0 = Date.now();
      const body = await new Promise<{ radio?: string }>((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: "/api/key", method: "POST" }, (res) => {
          let b = "";
          res.on("data", (c) => (b += c));
          res.on("end", () => resolve(JSON.parse(b)));
        });
        req.on("error", reject);
        req.end(JSON.stringify({ line: "WX:97035" }));
      });
      assert.ok(Date.now() - t0 < 1500, `reply took ${Date.now() - t0} ms`);
      assert.equal(body.radio, "queued");
    });
    const sends = [1, 2, 3, 4, 5].map((i) => radio.send(`n ${i} ${CS}`).catch((e: Error) => e.message));
    const out = await Promise.all(sends.slice(0, 2));
    assert.ok(out.every((m) => /queue full/.test(String(m))), String(out));
    assert.ok(errs.some((e) => /queue full/.test(e)));
  } finally {
    console.error = log;
    radio.close();
  }
});

test("KISS refuses a payload whose last token only ends with the callsign", async () => {
  const radio = new KissTransport({ port: 1, callsign: "W1AW", connectTimeoutMs: 100 });
  await assert.rejects(radio.send("OK XW1AW"), /callsign/);
});

test("keying needs a loopback client, or the bearer token when QSOLINK_KISS_TOKEN is set", () => {
  const h = { host: "localhost:8787" };
  assert.equal(mayKey("127.0.0.1", h, {}), true);
  assert.equal(mayKey("192.168.1.9", h, {}), false);
  assert.equal(mayKey("127.0.0.1", { host: "evil.example" }, {}), false);
  assert.equal(mayKey("127.0.0.1", { ...h, "x-forwarded-for": "1.2.3.4" }, {}), false);
  const env = { QSOLINK_KISS_TOKEN: "s3cret" };
  assert.equal(mayKey("192.168.1.9", { authorization: "Bearer s3cret" }, env), true);
  assert.equal(mayKey("127.0.0.1", { ...h, authorization: "Bearer nope" }, env), false);
  assert.equal(mayKey("127.0.0.1", h, env), false);
});

test("a remote client gets the reply with radio: refused and nothing is sent to the TNC", async () => {
  const frames: Buffer[] = [];
  const tnc = net.createServer((s) => s.on("data", (d) => frames.push(d)));
  await new Promise<void>((r) => tnc.listen(0, "127.0.0.1", r));
  const radio = new KissTransport({ port: (tnc.address() as AddressInfo).port, callsign: CS });
  try {
    await withServer({ agent: async () => "Sunny", radio, rateLimit: 1000, dropRate: 0, fadeRate: 0 }, async (port) => {
      const res = await new Promise<{ radio?: string }>((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: "/api/key", method: "POST", headers: { host: "evil.example" } }, (r) => {
          let b = "";
          r.on("data", (c) => (b += c));
          r.on("end", () => resolve(JSON.parse(b)));
        });
        req.on("error", reject);
        req.end(JSON.stringify({ line: "WX:97035" }));
      });
      assert.equal(res.radio, "refused");
    });
    assert.equal(frames.length, 0);
  } finally {
    radio.close();
    tnc.close();
  }
});
