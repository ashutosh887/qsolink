// Measures how many WX requests over the proof ZIPs are still answered from the cache when NOAA is unreachable.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { weatherFor, ageLabel } from "../src/weather.ts";
import { finalize } from "../src/gateway.ts";
import { DEFAULT_MODE, budgetFor, byteLength } from "../src/budget.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CALLSIGN = "N0CALL";
const zips = [...new Set(
  readFileSync(join(ROOT, "proof", "messages.jsonl"), "utf8").trim().split("\n")
    .map((l) => JSON.parse(l)).filter((m) => m.template === "WX" && !m.malformed).map((m) => m.line.slice(3)),
)];

// A stand-in for api.weather.gov that returns the same JSON shapes, so the warm run needs no network.
const upstream = async (url) => {
  const body = url.includes("/alerts/") ? { features: [] }
    : url.includes("/points/") ? { properties: { forecast: "https://api.weather.gov/forecast/stub" } }
    : { properties: { periods: [
      { name: "Today", shortForecast: "Rain", temperature: 58, temperatureUnit: "F", windSpeed: "10 mph", windDirection: "SW" },
      { name: "Tonight", shortForecast: "Showers", temperature: 49, temperatureUnit: "F", windSpeed: "5 mph", windDirection: "S" },
    ] } };
  return { ok: true, status: 200, json: async () => body };
};
const down = async () => { throw new Error("NOAA unreachable"); };

const dir = mkdtempSync(join(tmpdir(), "outage-"));
const env = { QSOLINK_WX_CACHE: join(dir, "wx.json") };
const t0 = Date.now();
let clock = t0;
const opts = { env, now: () => clock };
const budget = budgetFor(DEFAULT_MODE);

async function run(f) {
  let answered = 0, cached = 0, fits = 0, signed = 0, failed = 0;
  for (const zip of zips) {
    try {
      const raw = await weatherFor(zip, f, undefined, opts);
      answered++;
      if (raw.startsWith("CACHED ")) cached++;
      const reply = finalize(raw, CALLSIGN);
      if (byteLength(reply) <= budget) fits++;
      if (reply.trimEnd().endsWith(CALLSIGN)) signed++;
    } catch { failed++; }
  }
  return { requests: zips.length, answered, cached, fitsBudget: fits, signed, failed };
}

const cold = await run(down); // nothing cached yet: the control
const warm = await run(upstream); // NOAA up, cache fills
clock = t0 + 3 * 3600_000; // three hours later
const outage = await run(down);

const result = {
  measuredAt: new Date().toISOString(),
  zips: zips.length,
  budgetBytes: budget,
  upstream: "stand-in for api.weather.gov (same JSON shape); the outage step uses a fetch that always throws",
  coldNoCache: cold,
  warm,
  outageAfterWarm: { ...outage, ageLabel: ageLabel(3 * 3600_000) },
};
writeFileSync(join(ROOT, "proof", "outage-replay.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
