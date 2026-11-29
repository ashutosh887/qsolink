// Failing cases found by the red-team run. Each test failed before its fix; they now run as normal tests.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer } from "../src/server.ts";
import { parse } from "../src/templates.ts";
import { handle } from "../src/gateway.ts";
import { byteLength } from "../src/budget.ts";

const CS = "K1ABC/P";
let server: Server, base: string;
before(async () => {
  server = createServer({ agent: async () => "OK", callsign: CS, rateLimit: 1000, dropRate: 0, fadeRate: 0, adaption: null, radio: null });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("BUG body `null` returns 400, not 500 (src/server.ts: data.line after JSON.parse)", async () => {
  const r = await fetch(base + "/api/key", { method: "POST", body: "null" });
  assert.equal(r.status, 400);
});

test("BUG percent-escape /%ZZ returns 4xx, not 500 (src/server.ts: decodeURIComponent(url.pathname))", async () => {
  assert.ok((await fetch(base + "/%ZZ")).status < 500);
});

test("BUG a multi-byte character split across body chunks is kept intact (src/server.ts: raw += chunk)", async () => {
  const line = "HFAsk:" + "\u00E9".repeat(100);
  const payload = Buffer.from(JSON.stringify({ line, seed: 1 }));
  const cut = payload.indexOf(Buffer.from("\u00E9")) + 1;
  const reply = await new Promise<{ up: { bytes: number } }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: new URL(base).port, path: "/api/key", method: "POST" }, (res) => {
      let s = "";
      res.on("data", (d) => (s += d));
      res.on("end", () => resolve(JSON.parse(s)));
    });
    req.on("error", reject);
    req.write(payload.subarray(0, cut));
    setTimeout(() => req.end(payload.subarray(cut)), 30);
  });
  assert.equal(reply.up.bytes, Buffer.byteLength(line));
});

test("BUG a NUL after the address is rejected (src/templates.ts: EMAIL_ADDR allows \\0)", () => {
  const r = parse("EMAIL:a@b.org\0:S:B");
  assert.equal(r.ok && r.template === "EMAIL" && r.to.includes("\0"), false);
});

test("BUG a NUL in agent text never reaches the reply (src/gateway.ts: finalize only collapses \\s)", async () => {
  const r = await handle("WX:97035", { agent: async () => "evil\0 INJECT", callsign: CS });
  assert.ok(!r.includes("\0") && byteLength(r) <= 256);
});

test("BUG an agent returning a non-string reply is a ghost, not a throw (src/gateway.ts:132 text.trim; kiroAgent passes JSON .reply unchecked)", async () => {
  const r = await handle("WX:97035", { agent: async () => ({ x: 1 }) as unknown as string, callsign: CS });
  assert.ok(r.endsWith(CS));
});

test("control characters in any template field are rejected with a KEY that parses", () => {
  const lines = ["WX:970\x0035", "POS:W1\x01AW", "EMAIL:a@b.org\0:S:B", "EMAIL:a@b.org:S\x1b:B", "EMAIL:a@b.org:S:B\x7f", "MSG:W1AW:HI\x9b", "MSG:W1\0AW:HI", "HFAsk:EVAC\0 ROUTE"];
  for (const l of lines) {
    const r = parse(l);
    assert.equal(r.ok, false, JSON.stringify(l));
    if (r.ok) continue;
    assert.match(r.ghost, /^ERR:CONTROL CHARS KEY:/);
    const key = r.ghost.slice(r.ghost.indexOf(" KEY:") + 5);
    assert.equal(parse(key).ok, true, key);
    assert.ok(!/[\x00-\x1f\x7f-\x9f]/.test(key));
  }
  assert.equal((parse("WX:970\x0035") as { ghost: string }).ghost, "ERR:CONTROL CHARS KEY:WX:97035");
  assert.equal(parse("WX:97035\n").ok, true, "a trailing newline is trimmed, not rejected");
});

test("C0 and C1 controls are stripped from agent text and from echoed lines", async () => {
  const a = await handle("WX:97035", { agent: async () => "A\x00B\x07C\x1bD\x7fE\x9bF\r\nG", callsign: CS });
  assert.equal(a, `ABCDEF G ${CS}`);
  const b = await handle("WX:97035", { agent: async () => null, callsign: CS });
  assert.equal(b, `ERR:NO SOURCE KEY:WX:97035 ${CS}`);
});

test("an agent that returns anything but text gives a signed NO SOURCE line", async () => {
  for (const v of [{ x: 1 }, 42, ["a"], true, undefined, NaN, Symbol.iterator, "", "   ", "\0"]) {
    const r = await handle("WX:97035", { agent: async () => v as unknown as string, callsign: CS });
    assert.equal(r, `ERR:NO SOURCE KEY:WX:97035 ${CS}`, String(v));
  }
});

test("a missing-key POS keeps its re-key line and says the same line cannot succeed", async () => {
  const { handleDetailed } = await import("../src/gateway.ts");
  const h = await handleDetailed("POS:W1AW", { agent: async () => "NO SOURCE: APRS key not set", callsign: CS });
  assert.equal(h.reply, `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW ${CS}`);
  assert.deepEqual(h.noSource, { reason: "APRS KEY NOT SET", permanent: true });
  const down = await handleDetailed("POS:W1AW", { agent: async () => "NO SOURCE: aprs.fi error", callsign: CS });
  assert.deepEqual(down.noSource, { reason: "APRS.FI ERROR", permanent: false });
  assert.equal((await handleDetailed("WX:97035", { agent: async () => "SUNNY", callsign: CS })).noSource, undefined);
});

test("the API reports noSource for a missing-key POS and keeps nextLine as the re-key line", async () => {
  const s = createServer({ agent: async () => "NO SOURCE: APRS key not set", callsign: CS, rateLimit: 1000, dropRate: 0, fadeRate: 0, adaption: null, radio: null });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  try {
    const port = (s.address() as AddressInfo).port;
    const r = await (await fetch(`http://127.0.0.1:${port}/api/key`, { method: "POST", body: JSON.stringify({ line: "POS:W1AW", seed: 1 }) })).json();
    assert.equal(r.ghost, true);
    assert.equal(r.nextLine, "POS:W1AW");
    assert.deepEqual(r.noSource, { reason: "APRS KEY NOT SET", permanent: true });
  } finally {
    s.close();
  }
});

test("a body over the limit is 413 by bytes, and invalid JSON shapes are 400", async () => {
  assert.equal((await fetch(base + "/api/key", { method: "POST", body: JSON.stringify({ line: "x", pad: "\u00E9".repeat(1100) }) })).status, 413);
  for (const body of ["null", "[]", "1", '"s"', "true", "{}", '{"line":null}', "\xff\xfe"]) {
    assert.equal((await fetch(base + "/api/key", { method: "POST", body })).status, 400, body);
  }
  assert.equal((await fetch(base + "/a%00b")).status, 400);
});
