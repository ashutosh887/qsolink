// Build-time filter for model-proposed dictionary entries: keeps an entry only if it is shorter, collision-free and saves bytes.
import { byteLength } from "./budget.ts";

// A phrase must be short and recur, so an entry is a reusable abbreviation and not a memorised sentence.
export const MAX_PHRASE_WORDS = 4;
export const MIN_OCCURRENCES = 3;

export type Dictionary = Record<string, string>;
export type Entry = { token: string; phrase: string };
export type Rejected = Entry & { reason: string };
export type GrowResult = { kept: Entry[]; rejected: Rejected[]; bytesBefore: number; bytesAfter: number };

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const B = "(?<![A-Za-z0-9])";
const E = "(?![A-Za-z0-9])";

const wordsOf = (s: string) => norm(s).toUpperCase().match(/[A-Z0-9]+/g) ?? [];

// Same substitution as compress() in src/compress.ts, for any dictionary: longest phrase first, uppercase output.
export function compressWith(dict: Dictionary, text: string): string {
  const pairs = Object.entries(dict).map(([t, p]) => [t.toUpperCase(), norm(p).toUpperCase()] as const);
  if (pairs.length === 0) return norm(text).toUpperCase();
  const byPhrase = [...pairs].sort((a, b) => b[1].length - a[1].length);
  const toToken = new Map(byPhrase.map(([t, p]) => [p, t]));
  const re = new RegExp(`${B}(?:${byPhrase.map(([, p]) => esc(p)).join("|")})${E}`, "gi");
  return norm(text).toUpperCase().replace(re, (m) => toToken.get(m) ?? m);
}

function occurrences(phrase: string, corpus: string[]): number {
  const re = new RegExp(`${B}${esc(norm(phrase).toUpperCase())}${E}`, "g");
  return corpus.reduce((n, t) => n + (norm(t).toUpperCase().match(re)?.length ?? 0), 0);
}

export function corpusBytes(dict: Dictionary, corpus: string[]): number {
  return corpus.reduce((n, t) => n + byteLength(compressWith(dict, t)), 0);
}

export function corpusWords(corpus: string[]): Set<string> {
  return new Set(corpus.flatMap(wordsOf));
}

// Reads the entries out of a model reply: a JSON array, or an object with an "entries" array, optionally in a code fence.
export function parseProposals(reply: string): Entry[] {
  const start = reply.search(/[[{]/);
  if (start < 0) return [];
  const body = reply.slice(start, Math.max(reply.lastIndexOf("]"), reply.lastIndexOf("}")) + 1);
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  const list = Array.isArray(data) ? data : (data as { entries?: unknown })?.entries;
  if (!Array.isArray(list)) return [];
  return list.flatMap((e) =>
    typeof e?.token === "string" && typeof e?.phrase === "string" ? [{ token: e.token.trim().toUpperCase(), phrase: norm(e.phrase) }] : [],
  );
}

// Decides each proposal in order against the dictionary grown so far. `english` is an optional list of plain English words.
export function filterProposals(proposals: Entry[], dict: Dictionary, corpus: string[], english: ReadonlySet<string> = new Set()): GrowResult {
  const grown: Dictionary = { ...dict };
  const seenWords = corpusWords(corpus);
  const dictWords = () => new Set(Object.values(grown).flatMap(wordsOf));
  const phrases = () => new Set(Object.values(grown).map((p) => norm(p).toUpperCase()));
  const kept: Entry[] = [];
  const rejected: Rejected[] = [];
  const bytesBefore = corpusBytes(dict, corpus);
  let bytes = bytesBefore;

  for (const { token, phrase } of proposals) {
    const reject = (reason: string) => rejected.push({ token, phrase, reason });
    const upPhrase = norm(phrase).toUpperCase();
    if (!/^[A-Z0-9]+$/.test(token)) reject("token is not letters and digits");
    else if (upPhrase === "") reject("empty phrase");
    else if (byteLength(token) >= byteLength(upPhrase)) reject("token is not shorter than phrase");
    else if (wordsOf(upPhrase).length > MAX_PHRASE_WORDS) reject(`phrase is longer than ${MAX_PHRASE_WORDS} words`);
    else if (token in grown) reject("token already in dictionary");
    else if (phrases().has(upPhrase)) reject("phrase already in dictionary");
    else if (dictWords().has(token)) reject("token is a word in an existing phrase");
    else if (wordsOf(upPhrase).includes(token)) reject("token is a word in its own phrase");
    else if (seenWords.has(token)) reject("token is a word in the corpus");
    else if (english.has(token)) reject("token is a plain English word");
    else if (wordsOf(upPhrase).some((w) => w in grown)) reject("phrase contains an existing token");
    else if (occurrences(upPhrase, corpus) < MIN_OCCURRENCES) reject(`phrase occurs fewer than ${MIN_OCCURRENCES} times in the corpus`);
    else {
      const trial = { ...grown, [token]: phrase };
      const next = corpusBytes(trial, corpus);
      if (next >= bytes) reject("saves no bytes on the corpus");
      else {
        grown[token] = phrase;
        bytes = next;
        kept.push({ token, phrase });
      }
    }
  }
  return { kept, rejected, bytesBefore, bytesAfter: bytes };
}

// Runs one growth round: asks `propose` for entries, then filters them. The model never decides what is kept.
export async function growDictionary(
  dict: Dictionary,
  corpus: string[],
  propose: (dict: Dictionary, corpus: string[]) => Promise<Entry[]>,
  english?: ReadonlySet<string>,
): Promise<GrowResult> {
  return filterProposals(await propose(dict, corpus), dict, corpus, english);
}

// Reply text of WX and HFAsk rows from a traffic log, the only traffic a third-party model may see. MSG and EMAIL rows,
// operator lines, ghost lines and rows that do not parse are skipped, so one torn line cannot stop a run.
export function trafficTexts(log: string): string[] {
  const out: string[] = [];
  for (const l of log.split("\n")) {
    if (!l.trim()) continue;
    let row: unknown;
    try { row = JSON.parse(l); } catch { continue; }
    if (!row || typeof row !== "object") continue;
    const { template, reply } = row as { template?: unknown; reply?: unknown };
    if ((template === "WX" || template === "HFAsk") && typeof reply === "string" && reply.trim()) out.push(reply);
  }
  return out;
}
