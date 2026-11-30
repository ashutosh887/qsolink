// Build-time: asks a hosted model for dictionary entries, keeps only those src/dict-grow.ts accepts. Add --apply to write dict/dictionary.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { growDictionary, parseProposals, corpusBytes, trafficTexts } from "../src/dict-grow.ts";
import { loadMessages, baselineAgent } from "../proof/run.mjs";
import { parse } from "../src/templates.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DICT = join(ROOT, "dict", "dictionary.json");
const BASE = "https://api.prod.adaptionlabs.ai/api/v1";
const MODEL = "deepseek-v4-flash";

// Same shape as the HFAsk stub answer in proof/run.mjs, the one text the dictionary compresses at run time.
const HFASK_STUB = (q) =>
  `For "${q}": follow instructions from local emergency management. Move to higher ground if water is rising, ` +
  "do not drive through flood water, keep a battery radio on, boil or treat water before drinking, and check on neighbours " +
  "who may need help. Shelters are listed by county emergency management and the Red Cross.";

async function buildCorpus() {
  const corpus = [];
  for (const m of loadMessages()) {
    corpus.push(m.line);
    const req = parse(m.line);
    if (!req.ok) continue;
    if (req.template === "HFAsk") corpus.push(HFASK_STUB(req.question));
    else if (req.template === "WX" || req.template === "POS") corpus.push(String(await baselineAgent(req, m.line) ?? ""));
  }
  // Operator traffic goes to the model only on request, and only WX and HFAsk reply text (never MSG or EMAIL).
  const traffic = join(ROOT, "data", "traffic.jsonl");
  if (process.argv.includes("--include-traffic") && existsSync(traffic)) corpus.push(...trafficTexts(readFileSync(traffic, "utf8")));
  return corpus.filter(Boolean);
}

function prompt(dict, corpus) {
  const sample = [...new Set(corpus)].slice(0, 60).join("\n");
  return [
    "You extend a public abbreviation dictionary for 300-baud ham radio replies.",
    "Each entry maps a short uppercase TOKEN (letters and digits only) to an English PHRASE that appears in the traffic below.",
    "Rules: the token must be shorter than the phrase, must not be an English word, must not already exist, and must not be a word that appears in the traffic.",
    "Prefer phrases that repeat often. Reply with only a JSON array of {\"token\":\"...\",\"phrase\":\"...\"}, at most 25 entries. Think briefly.",
    `Existing entries: ${JSON.stringify(dict)}`,
    `Traffic:\n${sample}`,
  ].join("\n");
}

async function propose(dict, corpus) {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new Error("ADAPTION_API_KEY is not set (put it in .env and run with --env-file=.env)");
  let res;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: MODEL, max_tokens: 20000, messages: [{ role: "user", content: prompt(dict, corpus) }] }),
      signal: AbortSignal.timeout(120_000),
    });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, Number(res.headers.get("retry-after") ?? 15) * 1000));
  }
  if (!res.ok) throw new Error(`model API returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const choice = data.choices?.[0];
  const entries = parseProposals(choice?.message?.content ?? "");
  if (entries.length === 0) throw new Error(`model returned no usable entries (finish_reason ${choice?.finish_reason}, ${String(choice?.message?.content ?? "").slice(0, 300)})`);
  return entries;
}

// Plain English words from the system list when it exists; the corpus check still runs without it.
function englishWords() {
  const f = "/usr/share/dict/words";
  return new Set(existsSync(f) ? readFileSync(f, "utf8").split("\n").map((w) => w.trim().toUpperCase()).filter((w) => /^[A-Z]+$/.test(w)) : []);
}

const dict = JSON.parse(readFileSync(DICT, "utf8"));
const corpus = await buildCorpus();
const result = await growDictionary(dict, corpus, propose, englishWords());
const saved = result.bytesBefore - result.bytesAfter;
console.log(JSON.stringify({ model: MODEL, date: new Date().toISOString().slice(0, 10), corpusLines: corpus.length, ...result, saved }, null, 2));

if (process.argv.includes("--apply") && result.kept.length > 0) {
  const grown = { ...dict, ...Object.fromEntries(result.kept.map((e) => [e.token, e.phrase.toLowerCase()])) };
  if (corpusBytes(grown, corpus) !== result.bytesAfter) throw new Error("lowercased phrases change the byte count; not writing");
  writeFileSync(DICT, JSON.stringify(grown, null, 2) + "\n");
  console.log(`wrote ${result.kept.length} entries to dict/dictionary.json`);
}
