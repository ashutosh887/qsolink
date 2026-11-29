// Tests for the MCP servers, the weather and position lookups, and the WX outage replay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { weatherFor, positionFor, ageLabel } from "../src/weather.ts";
import { handle, type Agent } from "../src/gateway.ts";
import { withinBudget, BUDGETS, type Mode } from "../src/budget.ts";

function rpc(script: string, calls: object[], env: Record<string, string> = {}): Promise<any[]> {
  return new Promise((resolve) => {
    const p = spawn("node", [script], { env: { ...process.env, ...env } });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => resolve(out.trim().split("\n").map((l) => JSON.parse(l))));
    p.stdin.end(calls.map((c) => JSON.stringify(c)).join("\n") + "\n");
  });
}

test("reply server lists send_reply and appends to the outbox", async () => {
  const outbox = join(mkdtempSync(join(tmpdir(), "qso-")), "out.jsonl");
  const res = await rpc("mcp/reply.mjs", [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "send_reply", arguments: { reply: "OK K1ABC" } } },
  ], { QSOLINK_OUTBOX: outbox });
  assert.equal(res[1].result.tools[0].name, "send_reply");
  assert.equal(res[2].result.content[0].text, "SENT");
  assert.equal(JSON.parse(readFileSync(outbox, "utf8")).reply, "OK K1ABC");
});

test("weather summary uses forecast and alerts from a stubbed NOAA", async () => {
  const stub = (async (url: string) => {
    const body = url.includes("/points/")
      ? { properties: { forecast: "https://api.weather.gov/gridpoints/X/1,1/forecast" } }
      : url.includes("alerts")
        ? { features: [{ properties: { event: "Flood Watch" } }] }
        : { properties: { periods: [{ name: "Today", shortForecast: "Rain", temperature: 50, temperatureUnit: "F", windSpeed: "5 mph", windDirection: "N" }] } };
    return { ok: true, json: async () => body };
  }) as unknown as typeof fetch;
  const dir = mkdtempSync(join(tmpdir(), "qso-"));
  const file = join(dir, "z.tsv");
  (await import("node:fs")).writeFileSync(file, "GEOID\tA\tB\tC\tD\tLAT\tLON\n97035\t1\t1\t1\t1\t45.4\t-122.7\n");
  const text = await weatherFor("97035", stub, file);
  assert.match(text, /Today: Rain, 50F/);
  assert.match(text, /ALERTS: Flood Watch/);
});

test("weather says NO SOURCE for an unknown ZIP and position without a key", async () => {
  assert.match(await weatherFor("00000", fetch, "/nonexistent"), /^NO SOURCE/);
  assert.match(await positionFor("W1AW", undefined), /^NO SOURCE/);
});

const NOAA_OK = (async (url: string) => {
  const body = url.includes("/points/")
    ? { properties: { forecast: "https://api.weather.gov/gridpoints/X/1,1/forecast" } }
    : url.includes("alerts")
      ? { features: [] }
      : { properties: { periods: [{ name: "Tonight", shortForecast: "Clear", temperature: 41, temperatureUnit: "F", windSpeed: "3 mph", windDirection: "W" }] } };
  return { ok: true, json: async () => body };
}) as unknown as typeof fetch;
const NOAA_DOWN = (async () => ({ ok: false, status: 503, json: async () => ({}) })) as unknown as typeof fetch;
const NOAA_HANG = (() => new Promise(() => {})) as unknown as typeof fetch;

function zcta(...zips: string[]): string {
  const file = join(mkdtempSync(join(tmpdir(), "qso-")), "z.tsv");
  writeFileSync(file, "GEOID\tA\tB\tC\tD\tLAT\tLON\n" + zips.map((z) => `${z}\t1\t1\t1\t1\t45.4\t-122.7\n`).join(""));
  return file;
}

test("ageLabel rounds down to minutes, hours or days", () => {
  assert.deepEqual([0, 45 * 60e3, 3 * 3600e3 + 59 * 60e3, 47 * 3600e3, 50 * 3600e3].map(ageLabel), ["0M", "45M", "3H", "47H", "2D"]);
});

test("WX replays the last good forecast, marked CACHED with its age, when NOAA fails", async () => {
  const file = zcta("10001");
  let t = Date.UTC(2026, 10, 29, 12);
  const opts = { env: {}, now: () => t };
  const live = await weatherFor("10001", NOAA_OK, file, opts);
  assert.match(live, /^Tonight: Clear/);
  t += 3 * 3600e3 + 10 * 60e3;
  assert.equal(await weatherFor("10001", NOAA_DOWN, file, opts), `CACHED 3H: ${live}`);
});

test("WX replays the cache when NOAA times out", async () => {
  const file = zcta("10002");
  let t = 1_000_000;
  const opts = { env: {}, now: () => t, timeoutMs: 20 };
  const live = await weatherFor("10002", NOAA_OK, file, opts);
  t += 45 * 60e3;
  assert.equal(await weatherFor("10002", NOAA_HANG, file, opts), `CACHED 45M: ${live}`);
});

test("WX with no cached forecast keeps the NOAA error", async () => {
  await assert.rejects(weatherFor("10003", NOAA_DOWN, zcta("10003"), { env: {} }), /503/);
});

test("WX cache file survives a restart and is used when memory has nothing newer", async () => {
  const cache = join(mkdtempSync(join(tmpdir(), "qso-")), "wx.json");
  const file = zcta("10004");
  writeFileSync(cache, JSON.stringify({ "10004": { text: "Today: Snow, 20F, wind 10 mph N\nALERTS: none", at: 0 } }));
  const r = await weatherFor("10004", NOAA_DOWN, file, { env: { QSOLINK_WX_CACHE: cache }, now: () => 2 * 86400e3 });
  assert.equal(r, "CACHED 2D: Today: Snow, 20F, wind 10 mph N\nALERTS: none");
  await weatherFor("10004", NOAA_OK, file, { env: { QSOLINK_WX_CACHE: cache }, now: () => 5 });
  assert.equal(JSON.parse(readFileSync(cache, "utf8"))["10004"].at, 5);
});

test("a stale WX reply through the gateway is one line, signed and within every budget", async () => {
  const file = zcta("10005");
  let t = 0;
  const big = (async (url: string) => {
    const r = await (NOAA_OK as any)(url);
    const body = await r.json();
    if (body.properties?.periods) body.properties.periods[0].shortForecast = "Heavy rain and wind ".repeat(30);
    return { ok: true, json: async () => body };
  }) as unknown as typeof fetch;
  let src: typeof fetch = big;
  const agent: Agent = async (req) => req.template === "WX" ? weatherFor(req.zip, src, file, { env: {}, now: () => t }) : null;
  await handle("WX:10005", { agent, callsign: "K1ABC" });
  src = NOAA_DOWN;
  t = 3600e3;
  for (const mode of Object.keys(BUDGETS) as Mode[]) {
    const r = await handle("WX:10005", { agent, callsign: "K1ABC", mode });
    assert.match(r, /^CACHED 1H: Tonight: Heavy rain/);
    assert.ok(withinBudget(r, mode) && r.endsWith(" K1ABC") && !r.includes("\n"));
  }
});

test("reply server stores a MSG and refuses business traffic in send_email", async () => {
  const mailbox = join(mkdtempSync(join(tmpdir(), "qso-")), "mailbox.jsonl");
  const res = await rpc("mcp/reply.mjs", [
    { jsonrpc: "2.0", id: 1, method: "tools/list" },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "store_message", arguments: { callsign: "W1AW", text: "ALL SAFE" } } },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "send_email", arguments: { to: "a@b.org", subject: "INVOICE", body: "PAY" } } },
  ], { QSOLINK_MAILBOX: mailbox, QSOLINK_CALLSIGN: "K1ABC" });
  const byId = Object.fromEntries(res.map((r) => [r.id, r]));
  assert.deepEqual(byId[1].result.tools.map((t: any) => t.name), ["send_reply", "send_email", "store_message"]);
  assert.equal(byId[2].result.content[0].text, "STORED MSG M1 FOR W1AW");
  assert.equal(byId[3].result.content[0].text, "ERR:PART97:NO BUSINESS TRAFFIC");
  assert.equal(JSON.parse(readFileSync(mailbox, "utf8")).via, "K1ABC");
});
