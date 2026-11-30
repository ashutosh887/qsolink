// HFAsk: answers a question from a search source, compressed with the published dictionary, with a source tag.
import type { Agent } from "./gateway.ts";
import { budgetFor, byteLength, fitToBudget, DEFAULT_MODE, type Mode } from "./budget.ts";
import { compress, shortSource } from "./compress.ts";
import { stationCallsign } from "./part97.ts";
import type { Adaption } from "./adaption.ts";

export type Search = (q: string) => Promise<{ answer: string; url: string } | null>;

// Wikipedia article URLs run past the 30-byte default, and a cut-off URL would point nowhere.
const SRC_MAX = 60;

// An answer that would be cut is rewritten by the model, then a second pass names any claim the source does not state.
// A rewrite with a flagged claim is dropped for the source's first sentence; a failed check leaves today's cut.
async function squeezeAnswer(source: string, room: number, adaption: Adaption): Promise<string | null> {
  try {
    const squeezed = await adaption.squeeze(source, room);
    if (!squeezed) return null;
    const flagged = await adaption.flaggedClaims(source, squeezed);
    if (!flagged) return null;
    return compress(flagged.length ? source.split(/(?<=[.!?])\s/)[0] : squeezed);
  } catch {
    return null;
  }
}

// HFAsk agent: compressed answer plus SRC. If too long, the answer is cut so SRC and the callsign survive.
export function hfaskAgent(search: Search, opts: { mode?: Mode; callsign?: string; adaption?: Adaption | null } = {}): Agent {
  return async (req) => {
    if (req.template !== "HFAsk") return null;
    const hit = await search(req.question);
    if (!hit) return null;
    const src = ` SRC:${shortSource(hit.url, SRC_MAX)}`;
    let answer = compress(hit.answer);
    const room = Math.max(0, budgetFor(opts.mode ?? DEFAULT_MODE) - byteLength(` ${opts.callsign ?? stationCallsign()}`) - byteLength(src));
    if (opts.adaption && room > 0 && byteLength(answer) > room) answer = (await squeezeAnswer(hit.answer, room, opts.adaption)) ?? answer;
    return fitToBudget(answer, opts.mode, room) + src;
  };
}

const TABLE: { keys: string[]; answer: string; url: string }[] = [
  { keys: ["evac*"], answer: "Evacuation: use the routes posted by county emergency management. Leave early. Take water, ID and medicine.", url: "https://www.ready.gov/evacuation" },
  { keys: ["tornado*"], answer: "Tornado warning: go to shelter in the lowest floor, interior room, away from windows.", url: "https://www.weather.gov/safety/tornado" },
  { keys: ["flood*"], answer: "Flash flood: move to higher ground. Never drive through a flooded road.", url: "https://www.weather.gov/safety/flood" },
  { keys: ["water", "drink*"], answer: "No water safe? Boil water for one minute before drinking water.", url: "https://www.ready.gov/water" },
  { keys: ["power", "outage"], answer: "Power outage: use a generator outdoors only. Keep fridge shut. Check in on neighbors.", url: "https://www.ready.gov/power-outages" },
  { keys: ["first aid", "bleed*"], answer: "Bleeding: apply firm pressure with clean cloth. Call ambulance if bleeding continues.", url: "https://www.redcross.org/take-a-class/first-aid" },
];

// A key matches a whole word, with an optional plural s. A trailing * marks a stem (evac*: evacuate, evacuation).
// "waterloo" must not hit "water" and "powerpoint" must not hit "power".
const keyPattern = (k: string): RegExp => {
  const stem = k.endsWith("*");
  const body = (stem ? k.slice(0, -1) : k).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(?<![a-z0-9])${body}${stem ? "[a-z]*" : "s?"}(?![a-z0-9])`);
};
const TABLE_PATTERNS = TABLE.map((r) => r.keys.map(keyPattern));

export const staticSearch: Search = async (q) => {
  const s = q.toLowerCase();
  const hit = TABLE.find((_, i) => TABLE_PATTERNS[i].some((re) => re.test(s)));
  return hit ? { answer: hit.answer, url: hit.url } : null;
};

const WIKI_API = "https://en.wikipedia.org/w/api.php";
// Wikimedia asks for a descriptive User-Agent with contact information.
const WIKI_USER_AGENT = "qsolink/0.1 (https://github.com/ashutosh887/qsolink) node";

// Live source: the intro of the best matching English Wikipedia article. Any failure means no answer.
export function makeLiveSearch(f: typeof fetch = fetch, timeoutMs = 4000): Search {
  return async (q) => {
    const query = q.trim().slice(0, 200);
    if (!query) return null;
    const params = new URLSearchParams({
      action: "query", generator: "search", gsrsearch: query, gsrlimit: "1", prop: "extracts|info",
      exintro: "1", explaintext: "1", exsentences: "2", inprop: "url", redirects: "1", format: "json", formatversion: "2",
    });
    try {
      const res = await f(`${WIKI_API}?${params}`, {
        headers: { "User-Agent": WIKI_USER_AGENT, "Api-User-Agent": WIKI_USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return null;
      const page = (await res.json())?.query?.pages?.[0];
      const url: unknown = page?.canonicalurl;
      const extract: unknown = page?.extract;
      if (typeof url !== "string" || typeof extract !== "string") return null;
      // Parentheses (pronunciations, dates) cost bytes on a 300-baud link; disambiguation pages answer nothing.
      const answer = extract.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
      if (!answer || /\b(may|can) (also )?refer to\b/i.test(answer)) return null;
      if (shortSource(url, SRC_MAX) !== shortSource(url, Infinity)) return null;
      return { answer, url };
    } catch {
      return null;
    }
  };
}

export const liveSearch: Search = makeLiveSearch();

// Try each search in order; the first answer wins.
export function firstAnswer(...searches: Search[]): Search {
  return async (q) => {
    for (const s of searches) {
      const hit = await s(q);
      if (hit) return hit;
    }
    return null;
  };
}
