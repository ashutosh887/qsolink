// Tests for the MCP servers and the weather and position lookups.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { weatherFor, positionFor } from "../src/weather.ts";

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
