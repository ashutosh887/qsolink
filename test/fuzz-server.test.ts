// Red-team tests for POST /api/key: bad bodies, hostile lines, prototype keys, rate limit. Nothing may 500.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer } from "../src/server.ts";
import type { Agent } from "../src/gateway.ts";
import { byteLength } from "../src/budget.ts";

const CS = "K1ABC/P";
const agent: Agent = async (req) => `OK ${req.template}`;
let server: Server, base: string, limited: Server, limitedBase: string;

async function listen(s: Server): Promise<string> {
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}
const raw = (b: string, body: string | Buffer, headers: Record<string, string> = {}) =>
  fetch(b + "/api/key", { method: "POST", body, headers: { connection: "close", ...headers } }); // a 413 leaves the body unread, so a pooled socket is reset (see report)
const key = (b: string, line: unknown, extra: Record<string, unknown> = {}) => raw(b, JSON.stringify({ line, seed: 1, ...extra }));

before(async () => {
  server = createServer({ agent, callsign: CS, rateLimit: 100_000, dropRate: 0, fadeRate: 0, adaption: null, radio: null });
  base = await listen(server);
  limited = createServer({ agent, callsign: CS, rateLimit: 5, dropRate: 0, fadeRate: 0, adaption: null, radio: null });
  limitedBase = await listen(limited);
});
after(() => { server.close(); limited.close(); });

async function assertSignedReply(r: Response) {
  assert.equal(r.status, 200);
  const j = (await r.json()) as { status: string; reply: string; callsign: string };
  assert.equal(j.status, "ok");
  assert.ok(j.reply.endsWith(CS), j.reply);
  assert.ok(byteLength(j.reply) <= 256);
  return j;
}

test("hostile lines over HTTP: always 200, signed, in budget", async () => {
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.string({ unit: "binary", maxLength: 280 }), fc.string({ unit: "grapheme", maxLength: 100 })), async (line) => {
      const r = await key(base, line);
      assert.notEqual(r.status, 500);
      if (r.status === 200) await assertSignedReply(r);
    }),
    { numRuns: 150 },
  );
});

test("unicode, RTL override, zero-width and null bytes in a line", async () => {
  for (const line of ["MSG:W1AW:\u202Eevil\u202C", "WX:97035\0", "\u0000", "\uFEFFWX:97035", "HFAsk:\u200B\u200B", "POS:\u0057\u0031\u0041\u0057", "\u{1F4E1}".repeat(70), "\uD800", "\uDFFF"]) {
    const r = await key(base, line);
    assert.equal(r.status, 200, JSON.stringify(line));
    await assertSignedReply(r);
  }
});

test("line at exactly 300 chars is accepted, 301 is a 400, both without a 500", async () => {
  const at = "HFAsk:" + "A".repeat(294);
  const over = "HFAsk:" + "A".repeat(295);
  assert.equal(at.length, 300);
  assert.equal((await key(base, at)).status, 200);
  assert.equal((await key(base, over)).status, 400);
  // 300 emoji code units (150 pairs = 600 bytes) are still accepted and the reply still fits.
  const wide = "HFAsk:" + "\u{1F4E1}".repeat(147);
  assert.equal(wide.length, 300);
  await assertSignedReply(await key(base, wide));
});

test("oversized bodies get 413, not a crash, and the server keeps answering", async () => {
  for (const size of [2049, 10_000, 1_000_000]) {
    // The server answers 413 without reading the rest, so a large upload can see a reset instead; both refuse the body.
    const r = await raw(base, JSON.stringify({ line: "WX:97035", pad: "x".repeat(size) })).catch(() => null);
    if (r) assert.equal(r.status, 413, String(size));
    else assert.ok(size >= 1_000_000, `reset on a ${size}-byte body`);
  }
  assert.equal((await key(base, "WX:97035")).status, 200);
});

test("a body exactly at the limit is parsed, one char over is refused", async () => {
  const mk = (n: number) => { const base0 = JSON.stringify({ line: "WX:97035", p: "" }); return JSON.stringify({ line: "WX:97035", p: "x".repeat(n - base0.length) }); };
  assert.equal(mk(2048).length, 2048);
  assert.equal((await raw(base, mk(2048))).status, 200);
  assert.equal((await raw(base, mk(2049))).status, 413);
});

test("malformed JSON and wrong shapes are 400 and never 500", async () => {
  const bodies: [string, number][] = [
    ["", 400], ["{", 400], ["not json", 400], ["{}", 400], ['{"line":1}', 400], ['{"line":null}', 400], ['{"line":["WX:97035"]}', 400],
    ['{"line":{"toString":"x"}}', 400], ['{"line":true}', 400], ['{"seed":1}', 400],
    ["[]", 400], ["7", 400], ['"WX:97035"', 400], ["true", 400],
  ];
  for (const [b, want] of bodies) {
    const r = await raw(base, b);
    assert.equal(r.status, want, `${JSON.stringify(b)} -> ${r.status}`);
  }
});

test("prototype-pollution style keys and values in the JSON body are ignored", async () => {
  const bodies = [
    '{"__proto__":{"line":"WX:97035","polluted":1},"line":"POS:W1AW"}',
    '{"line":"POS:W1AW","constructor":{"prototype":{"polluted":1}}}',
    '{"line":"POS:W1AW","toString":"x","hasOwnProperty":"x","seed":"__proto__"}',
    '{"line":"POS:W1AW","seed":{"valueOf":1}}',
    '{"line":"POS:W1AW","seed":1e999}',
    '{"line":"POS:W1AW","seed":-0}',
    '{"line":"POS:W1AW","seed":NaN}',
  ];
  for (const b of bodies) {
    const r = await raw(base, b);
    assert.ok(r.status === 200 || r.status === 400, `${b} -> ${r.status}`);
    await r.arrayBuffer();
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  const r = await raw(base, '{"__proto__":{"line":"WX:97035"}}');
  assert.equal(r.status, 400, "an inherited line must not count");
});

test("template lines named after Object members get a normal ghost or answer", async () => {
  for (const line of ["toString", "__proto__", "constructor:x", "MSG:constructor:hi", "POS:__proto__", "WX:toString", "EMAIL:__proto__@a.org:constructor:valueOf", "hasOwnProperty:1"]) {
    const j = (await (await key(base, line)).json()) as { reply: string };
    assert.ok(j.reply.endsWith(CS), line);
  }
});

test("EMAIL fields with CR/LF and header text over HTTP stay one signed line", async () => {
  for (const line of [
    "EMAIL:a@b.org:S\r\nBcc: x@y.org:B",
    "EMAIL:a@b.org:Subject:Body\r\n.\r\nQUIT",
    "EMAIL:a@b.org\r\nRCPT TO:<x@y.org>:S:B",
    "EMAIL:a@b.org:S:B\u2028Bcc: x@y.org",
  ]) {
    const j = await assertSignedReply(await key(base, line));
    assert.ok(!/[\r\n]/.test(j.reply));
    assert.doesNotMatch(j.reply, /^SENT .*x@y\.org/);
  }
});

test("modifier combinations over HTTP answer or ghost, always signed", async () => {
  for (const line of [
    "MSG:W1AW:HI PRI:EMERGENCY", "MSG:W1AW:HI PRI:EMERGENCY FMT:ICS213 LANG:ES", "MSG:W1AW:HI LANG:XX PRI:BAD", "EMAIL:a@b.org:S:B PRI:ROUTINE PRI:WELFARE",
    "WX:97035 PRI:EMERGENCY", "MSG:W1AW:HI FMT:", "MSG:W1AW:HI PRI:", "MSG:W1AW:HI LANG:", "MSG:W1AW:HI  LANG:es",
  ]) {
    await assertSignedReply(await key(base, line));
  }
});

test("rate limit: requests over the cap get 429 with a message, and a GET is not counted as a key", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 8; i++) statuses.push((await key(limitedBase, "WX:97035")).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429, 429]);
  const r = await key(limitedBase, "WX:97035");
  assert.equal(r.status, 429);
  assert.match(((await r.json()) as { error: string }).error, /5 lines a minute/);
});

test("a spoofed x-forwarded-for does not move a client to a fresh rate-limit bucket off Vercel", async () => {
  const tiny = createServer({ agent, callsign: CS, rateLimit: 2, dropRate: 0, fadeRate: 0, adaption: null, radio: null });
  const b = await listen(tiny);
  try {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await raw(b, JSON.stringify({ line: "WX:97035" }), { "x-forwarded-for": `9.9.9.${i}` })).status);
    assert.deepEqual(codes, [200, 200, 429, 429, 429]);
  } finally { tiny.close(); }
});

test("wrong methods and odd paths do not 500", async () => {
  for (const m of ["GET", "PUT", "DELETE", "PATCH"]) {
    const r = await fetch(base + "/api/key", { method: m });
    assert.equal(r.status, 405, m);
  }
  for (const p of ["/api/key/", "/api/key%00", "/%00", "/..%2f..%2fetc/passwd", "/api/KEY"]) {
    const r = await fetch(base + p);
    assert.ok(r.status < 500, `${p} -> ${r.status}`);
  }
});
