// Data sources behind WX and POS: api.weather.gov forecasts (with a last-good replay for outages) and aprs.fi positions.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USER_AGENT = "qsolink/1.0 (https://qsolink.vercel.app)";
type Fetch = typeof fetch;
// Anchored to the repo, not the working folder: the runtime agent runs from a clean workspace.
const ZCTA = resolve(fileURLToPath(import.meta.url), "../../data/zcta.tsv");

function zipToLatLon(zip: string, file = ZCTA): { lat: number; lon: number } | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  for (const row of text.split("\n")) {
    const c = row.split("\t");
    if (c[0] === zip) return { lat: Number(c[5]), lon: Number(c[6]?.trim()) };
  }
  return null;
}

async function getJson(url: string, f: Fetch, signal?: AbortSignal): Promise<any> {
  const res = await f(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" }, signal });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

// Last good forecast per ZIP, kept in memory and, when QSOLINK_WX_CACHE is set, in that JSON file.
type CacheEntry = { text: string; at: number };
const memory = new Map<string, CacheEntry>();

function cacheFile(env: Record<string, string | undefined>): string | undefined {
  return env.QSOLINK_WX_CACHE || undefined;
}

function readCacheFile(file: string): Record<string, CacheEntry> {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function remember(zip: string, text: string, now: number, file: string | undefined): void {
  const entry = { text, at: now };
  memory.set(zip, entry);
  if (!file) return;
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ ...readCacheFile(file), [zip]: entry }));
  } catch {
    // A cache write failure must not cost the operator a live answer.
  }
}

function recall(zip: string, file: string | undefined): CacheEntry | undefined {
  const fromFile = file ? readCacheFile(file)[zip] : undefined;
  const fromMemory = memory.get(zip);
  if (!fromFile) return fromMemory;
  if (!fromMemory) return fromFile;
  return fromFile.at > fromMemory.at ? fromFile : fromMemory;
}

// Age of a cached forecast, rounded down: 45M, 3H, 2D.
export function ageLabel(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min}M`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h}H` : `${Math.floor(h / 24)}D`;
}

const WX_TIMEOUT_MS = 8000;
const POS_TIMEOUT_MS = 5000;

// Live forecast when NOAA answers. When it fails or times out, the last good forecast for the ZIP,
// prefixed CACHED <age>:. With no cached forecast, the NOAA error propagates as before.
export async function weatherFor(
  zip: string,
  f: Fetch = fetch,
  zctaFile?: string,
  opts: { env?: Record<string, string | undefined>; now?: () => number; timeoutMs?: number } = {},
): Promise<string> {
  const loc = zipToLatLon(zip, zctaFile);
  if (!loc) return "NO SOURCE: ZIP not found";
  const env = opts.env ?? process.env;
  const now = opts.now ?? Date.now;
  const file = cacheFile(env);
  const ctl = new AbortController();
  try {
    const text = await withTimeout(liveWeather(loc, f, ctl.signal), opts.timeoutMs ?? WX_TIMEOUT_MS);
    remember(zip, text, now(), file);
    return text;
  } catch (err) {
    ctl.abort(); // a timed-out request must not keep its socket open
    const hit = recall(zip, file);
    if (!hit) throw err;
    return `CACHED ${ageLabel(now() - hit.at)}: ${hit.text}`;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("NOAA timeout")), ms); });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

async function liveWeather(loc: { lat: number; lon: number }, f: Fetch, signal: AbortSignal): Promise<string> {
  const point = await getJson(`https://api.weather.gov/points/${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`, f, signal);
  const [forecast, alerts] = await Promise.all([
    getJson(point.properties.forecast, f, signal),
    getJson(`https://api.weather.gov/alerts/active?point=${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`, f, signal),
  ]);
  const periods = (forecast.properties.periods as any[]).slice(0, 2).map(
    (p) => `${p.name}: ${p.shortForecast}, ${p.temperature}${p.temperatureUnit}, wind ${p.windSpeed} ${p.windDirection}`,
  );
  const al = (alerts.features as any[]).map((a) => a.properties.event);
  return [...periods, al.length ? `ALERTS: ${al.join("; ")}` : "ALERTS: none"].join("\n");
}

export async function positionFor(callsign: string, key: string | undefined, f: Fetch = fetch): Promise<string> {
  if (!key) return "NO SOURCE: APRS key not set";
  const url = `https://api.aprs.fi/api/get?name=${encodeURIComponent(callsign)}&what=loc&apikey=${encodeURIComponent(key)}&format=json`;
  let j: any;
  try {
    const res = await f(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(POS_TIMEOUT_MS) });
    if (!res.ok) return "NO SOURCE: aprs.fi error";
    j = await res.json();
  } catch {
    return "NO SOURCE: aprs.fi unreachable";
  }
  const e = j.entries?.[0];
  if (j.result !== "ok" || !e) return "NO SOURCE: callsign not found on aprs.fi";
  return `${e.name} at ${e.lat},${e.lng} seen ${new Date(Number(e.lasttime) * 1000).toISOString()} (data: aprs.fi)`;
}
