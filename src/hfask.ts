// HFAsk: answers a question from a search source, compressed with the published dictionary, with a source tag.
import type { Agent } from "./gateway.ts";
import { budgetFor, byteLength, fitToBudget, DEFAULT_MODE, type Mode } from "./budget.ts";
import { compress, shortSource } from "./compress.ts";
import { stationCallsign } from "./part97.ts";

type Search = (q: string) => Promise<{ answer: string; url: string } | null>;

// HFAsk agent: compressed answer plus SRC. If too long, the answer is cut so SRC and the callsign survive.
export function hfaskAgent(search: Search, opts: { mode?: Mode; callsign?: string } = {}): Agent {
  return async (req) => {
    if (req.template !== "HFAsk") return null;
    const hit = await search(req.question);
    if (!hit) return null;
    const src = ` SRC:${shortSource(hit.url)}`;
    const answer = compress(hit.answer);
    const room = budgetFor(opts.mode ?? DEFAULT_MODE) - byteLength(` ${opts.callsign ?? stationCallsign()}`) - byteLength(src);
    return fitToBudget(answer, opts.mode, Math.max(0, room)) + src;
  };
}

const TABLE: { keys: string[]; answer: string; url: string }[] = [
  { keys: ["evac"], answer: "Evacuation: use the routes posted by county emergency management. Leave early. Take water, ID and medicine.", url: "https://www.ready.gov/evacuation" },
  { keys: ["tornado"], answer: "Tornado warning: go to shelter in the lowest floor, interior room, away from windows.", url: "https://www.weather.gov/safety/tornado" },
  { keys: ["flood"], answer: "Flash flood: move to higher ground. Never drive through a flooded road.", url: "https://www.weather.gov/safety/flood" },
  { keys: ["water", "drink"], answer: "No water safe? Boil water for one minute before drinking water.", url: "https://www.ready.gov/water" },
  { keys: ["power", "outage"], answer: "Power outage: use a generator outdoors only. Keep fridge shut. Check in on neighbors.", url: "https://www.ready.gov/power-outages" },
  { keys: ["first aid", "bleed"], answer: "Bleeding: apply firm pressure with clean cloth. Call ambulance if bleeding continues.", url: "https://www.redcross.org/take-a-class/first-aid" },
];

export const staticSearch: Search = async (q) => {
  const s = q.toLowerCase();
  const hit = TABLE.find((r) => r.keys.some((k) => s.includes(k)));
  return hit ? { answer: hit.answer, url: hit.url } : null;
};
