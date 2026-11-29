// Tests for the HTTP server and its /api/key endpoint.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer, clientIp } from "../src/server.ts";
import { createQuota, type Adaption } from "../src/adaption.ts";
import { directAgent } from "../src/agents.ts";
import { budgetFor, byteLength } from "../src/budget.ts";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A stand-in for the built site, so the static-file tests do not need a site build.
const WEB = mkdtempSync(join(tmpdir(), "qsolink-web-"));
mkdirSync(join(WEB, "assets"));
writeFileSync(join(WEB, "index.html"), "<p>Nothing transmits on air.</p>");
writeFileSync(join(WEB, "demo.html"), "<p>Key one line.</p>");
writeFileSync(join(WEB, "favicon.svg"), "<svg/>");
writeFileSync(join(WEB, "og.png"), "png");
writeFileSync(join(WEB, "OFL-IBMPlexMono.txt"), "licence");
writeFileSync(join(WEB, "assets", "font.woff2"), "woff2");

const CS = "K1ABC";
let server: Server, base: string;
let limited: Server, limitedBase: string;

async function listen(s: Server): Promise<string> {
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}
const post = (b: string, line: unknown, seed = 1) =>
  fetch(b + "/api/key", { method: "POST", body: JSON.stringify({ line, seed }) });

before(async () => {
  // No random drops or fades, so results are deterministic. Agent lines used here need no network.
  server = createServer({ agent: directAgent, callsign: CS, rateLimit: 1000, dropRate: 0, fadeRate: 0, webDir: WEB });
  base = await listen(server);
  limited = createServer({ agent: directAgent, callsign: CS, rateLimit: 20, dropRate: 0, fadeRate: 0 });
  limitedBase = await listen(limited);
});
after(() => { server.close(); limited.close(); });

test("serves the site index", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Nothing transmits on air/);
});

test("serves a page at its clean URL", async () => {
  const r = await fetch(base + "/demo");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.match(await r.text(), /Key one line/);
  assert.equal((await fetch(base + "/nope")).status, 404);
});

test("serves the favicon, a font and a font licence with the right types", async () => {
  for (const [path, type] of [
    ["/favicon.svg", "image/svg+xml"],
    ["/assets/font.woff2", "font/woff2"],
    ["/OFL-IBMPlexMono.txt", "text/plain; charset=utf-8"],
    ["/og.png", "image/png"],
  ]) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200, path);
    assert.equal(r.headers.get("content-type"), type, path);
  }
});

test("blocks path traversal", async () => {
  const r = await fetch(base + "/..%2fpackage.json");
  assert.equal(r.status, 404);
});

test("EMAIL line returns the full JSON shape", async () => {
  const j = await (await post(base, "EMAIL:a@b.org:SUBJ:BODY")).json();
  assert.equal(j.status, "ok");
  assert.equal(j.ghost, false);
  assert.equal(j.nextLine, null);
  assert.ok(j.reply.endsWith(CS));
  assert.ok(j.up.ms > 0 && j.up.bytes === byteLength("EMAIL:a@b.org:SUBJ:BODY"));
  assert.equal(j.down.bytes, byteLength(j.reply));
  assert.ok(j.down.bytes <= budgetFor());
  assert.ok(Array.isArray(j.timeline) && j.timeline.length > 0);
});

test("MSG line is accepted", async () => {
  const j = await (await post(base, "MSG:W1AW:HELLO")).json();
  assert.equal(j.status, "ok");
  assert.match(j.reply, /QUEUED MSG TO W1AW K1ABC$/);
});

test("malformed line gets a ghost with the next line to key", async () => {
  const j = await (await post(base, "wx:97035")).json();
  assert.equal(j.status, "ok");
  assert.equal(j.ghost, true);
  assert.equal(j.nextLine, "WX:97035");
  assert.match(j.reply, /^ERR:CASE KEY:WX:97035 K1ABC$/);
});

test("no template at all points to WX example", async () => {
  const j = await (await post(base, "hello")).json();
  assert.equal(j.ghost, true);
  assert.equal(j.nextLine, "WX:97035");
});

test("uplink drop skips the agent and echoes the operator's line", async () => {
  let called = 0;
  const s = createServer({ agent: async () => { called++; return "X"; }, callsign: CS, rateLimit: 100, dropRate: 1, fadeRate: 0 });
  const b = await listen(s);
  const j = await (await post(b, "MSG:W1AW:HELLO")).json();
  s.close();
  assert.equal(j.status, "lost-up");
  assert.equal(j.reply, "ERR:LINK DROPPED KEY:MSG:W1AW:HELLO");
  assert.equal(j.nextLine, "MSG:W1AW:HELLO");
  assert.equal(j.ghost, true);
  assert.equal(called, 0);
});

test("uplink fade cuts and skips the agent", async () => {
  let called = 0;
  const s = createServer({ agent: async () => { called++; return "X"; }, callsign: CS, rateLimit: 100, dropRate: 0, fadeRate: 1 });
  const b = await listen(s);
  const j = await (await post(b, "MSG:W1AW:HELLO")).json();
  s.close();
  assert.equal(j.status, "cut-up");
  assert.equal(j.reply, "ERR:TX CUT KEY:MSG:W1AW:HELLO");
  assert.equal(j.nextLine, "MSG:W1AW:HELLO");
  assert.equal(called, 0);
});

test("rejects lines over 300 chars and non-string lines", async () => {
  assert.equal((await post(base, "A".repeat(301))).status, 400);
  assert.equal((await post(base, 42)).status, 400);
  assert.equal((await post(base, "A".repeat(300))).status, 200);
});

test("rate limit: 21st request in a minute gets 429", async () => {
  const codes: number[] = [];
  for (let i = 0; i < 21; i++) codes.push((await post(limitedBase, "hello")).status);
  assert.equal(codes.slice(0, 20).every((c) => c === 200), true);
  assert.equal(codes[20], 429);
  const r = await post(limitedBase, "hello");
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /^The gateway takes 20 lines a minute\./);
});

test("clientIp: first x-forwarded-for entry on Vercel, the socket elsewhere", () => {
  const h = { "x-forwarded-for": " 203.0.113.9 , 10.0.0.1" };
  assert.equal(clientIp(h, "127.0.0.1", true), "203.0.113.9");
  assert.equal(clientIp(h, "127.0.0.1", false), "127.0.0.1");
  assert.equal(clientIp({}, "127.0.0.1", true), "127.0.0.1");
  assert.equal(clientIp({}, undefined, false), "?");
});

test("the API reports adaption:'capped' with the model-free reply once the per-IP cap is spent", async () => {
  const inner: Adaption = {
    translate: async (r) => "TRANSLATED " + r, squeeze: async () => null, suggest: async () => null, flaggedClaims: async () => [],
  };
  const s = createServer({ adaption: inner, quota: createQuota({ perIp: 1, global: 10 }), callsign: CS, rateLimit: 100, dropRate: 0, fadeRate: 0 });
  const b = await listen(s);
  try {
    const line = "HFAsk:how to treat a sprain LANG:TL";
    const a = await (await post(b, line)).json() as { adaption?: string; reply: string };
    const c = await (await post(b, line)).json() as { adaption?: string; reply: string };
    assert.equal(a.adaption, "used");
    assert.equal(c.adaption, "capped");
    assert.doesNotMatch(c.reply, /^TRANSLATED/);
    const plain = await (await post(b, "WX:BAD")).json() as { adaption?: string };
    assert.equal("adaption" in plain, false);
  } finally { s.close(); }
});

test("/api/key returns ordered decisions and keeps the old fields", async () => {
  const j = await (await post(base, "WX:9703")).json();
  assert.equal(j.status, "ok");
  assert.ok(typeof j.reply === "string" && typeof j.ghost === "boolean" && j.budget === budgetFor());
  assert.deepEqual(j.decisions.map((d: { check: string }) => d.check), ["template", "budget", "part97"]);
  assert.equal(j.decisions[0].decision, "block");
  assert.equal(j.decisions[1].bytes, byteLength(j.reply));
  assert.equal(j.decisions[1].decision, "allow");
});
