// Data sources behind WX and POS: api.weather.gov forecasts and alerts, aprs.fi positions.
import { readFileSync } from "node:fs";

const USER_AGENT = "qsolink (github.com/ashutosh887/qsolink)";
type Fetch = typeof fetch;

function zipToLatLon(zip: string, file = "data/zcta.tsv"): { lat: number; lon: number } | null {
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

async function getJson(url: string, f: Fetch): Promise<any> {
  const res = await f(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

// Returns a short plain-text summary: next two forecast periods plus active alert headlines.
export async function weatherFor(zip: string, f: Fetch = fetch, zctaFile?: string): Promise<string> {
  const loc = zipToLatLon(zip, zctaFile);
  if (!loc) return "NO SOURCE: ZIP not found";
  const point = await getJson(`https://api.weather.gov/points/${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`, f);
  const [forecast, alerts] = await Promise.all([
    getJson(point.properties.forecast, f),
    getJson(`https://api.weather.gov/alerts/active?point=${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`, f),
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
  const res = await f(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) return "NO SOURCE: aprs.fi error";
  const j: any = await res.json();
  const e = j.entries?.[0];
  if (j.result !== "ok" || !e) return "NO SOURCE: callsign not found on aprs.fi";
  return `${e.name} at ${e.lat},${e.lng} seen ${new Date(Number(e.lasttime) * 1000).toISOString()} (data: aprs.fi)`;
}
