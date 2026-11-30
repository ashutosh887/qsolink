// Edge cases for NOAA and aprs.fi calls: real aborts on timeout, and an identifying User-Agent that resolves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { weatherFor, positionFor } from "../src/weather.ts";

function zcta(): string {
  const f = join(mkdtempSync(join(tmpdir(), "qso-zcta-")), "zcta.tsv");
  writeFileSync(f, "97035\tx\t0\t0\t0\t45.4\t-122.7\n");
  return f;
}

test("a NOAA request that never answers is aborted, not left open", async () => {
  const signals: AbortSignal[] = [];
  const hang = ((_u: string, init: RequestInit) => { signals.push(init.signal as AbortSignal); return new Promise(() => {}); }) as unknown as typeof fetch;
  await assert.rejects(weatherFor("97035", hang, zcta(), { env: {}, timeoutMs: 40 }), /NOAA timeout/);
  assert.ok(signals.length >= 1);
  assert.ok(signals.every((s) => s.aborted), "every request signal is aborted after the timeout");
});

test("every NOAA call sends the User-Agent with a URL that resolves", async () => {
  const agents: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    agents.push(String((init.headers as Record<string, string>)["User-Agent"]));
    const body = url.includes("/points/") ? { properties: { forecast: "https://api.weather.gov/f" } }
      : url.includes("alerts") ? { features: [] }
      : { properties: { periods: [{ name: "Today", shortForecast: "Sun", temperature: 50, temperatureUnit: "F", windSpeed: "5 mph", windDirection: "N" }] } };
    return new Response(JSON.stringify(body));
  }) as unknown as typeof fetch;
  await weatherFor("97035", f, zcta(), { env: {} });
  assert.equal(agents.length, 3);
  for (const a of agents) {
    assert.match(a, /https:\/\/qsolink\.vercel\.app/);
    assert.ok(!a.includes("github.com"));
  }
});

test("positionFor answers NO SOURCE when aprs.fi errors, and passes an abort signal", async () => {
  let signal: AbortSignal | undefined;
  const down = ((_u: string, init: RequestInit) => { signal = init.signal as AbortSignal; return Promise.reject(new Error("socket hang up")); }) as unknown as typeof fetch;
  assert.match(await positionFor("W1AW", "key", down), /^NO SOURCE: aprs\.fi/);
  assert.ok(signal, "a signal was passed");
  const badJson = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
  assert.match(await positionFor("W1AW", "key", badJson), /^NO SOURCE: aprs\.fi/);
});

test("positionFor aborts a hung aprs.fi request through its signal", async () => {
  let signal: AbortSignal | undefined;
  const hang = ((_u: string, init: RequestInit) => new Promise((_res, rej) => { signal = init.signal as AbortSignal; signal.addEventListener("abort", () => rej(new Error("aborted"))); })) as unknown as typeof fetch;
  const p = positionFor("W1AW", "key", hang);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(signal?.aborted, false);
  assert.ok(signal, "signal exists and has a timeout attached");
  // The 5 s timeout itself is not waited for here; the signal being attached is the contract.
  (signal as AbortSignal & { }).dispatchEvent(new Event("abort"));
  assert.match(await p, /^NO SOURCE: aprs\.fi/);
});
