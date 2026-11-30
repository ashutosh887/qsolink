// Expands the published compression dictionary (dict/dictionary.json) in a reply, so a reader can see what a token such as FLSHFLD stands for.
import dictionary from "../../../dict/dictionary.json" with { type: "json" };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrases = new Map<string, string>(Object.entries(dictionary as Record<string, string>).map(([t, p]) => [t.toUpperCase(), p.replace(/\s+/g, " ").trim().toUpperCase()]));
const tokenRe = new RegExp(`(?<![A-Za-z0-9])(?:${[...phrases.keys()].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![A-Za-z0-9])`, "g");

// The reply with every whole-word dictionary token replaced by its phrase, or null when it holds none. Same rule as expand() in src/compress.ts, without changing the reply's case.
export function expandReading(reply: string): string | null {
  let hit = false;
  const out = reply.replace(tokenRe, (m) => { const p = phrases.get(m); if (p === undefined) return m; hit = true; return p; });
  return hit ? out : null;
}
