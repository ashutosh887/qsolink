// Proof runner: replays the 200-line set as operator sessions over a simulated 300-baud link, 5 seeded runs.
//   baseline: the raw source text sent down the link. No model, no budget fit, no callsign, no ghost lines.
//   qsolink:  handle() from src/gateway.ts with an offline stub agent standing in for the model turn.
// An operator gets up to 3 round trips per request. Everything is offline and deterministic.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { handle } from "../src/gateway.ts";
import { directAgent } from "../src/agents.ts";
import { parse, EXAMPLES } from "../src/templates.ts";
import { hfaskAgent } from "../src/hfask.ts";
import { byteLength, budgetFor, DEFAULT_MODE } from "../src/budget.ts";
import { ThrottledLink, rng } from "../src/transport.ts";
import { endsWithCallsign, stationCallsign } from "../src/part97.ts";
import { createAdaption, keepsNumbers, MODELS } from "../src/adaption.ts";
import { CUT_MARK } from "../src/budget.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODE = DEFAULT_MODE;
const BUDGET = budgetFor(MODE);
// 5% of transmissions are lost outright; fades are per byte, so a 256-byte reply fades about 8% of the time.
const LINK = { baud: 300, dropRate: 0.05, fadePerByte: 0.000325 };
const MAX_ROUND_TRIPS = 3;
const SEEDS = [1, 2, 3, 4, 5];

export function loadMessages(file = join(HERE, "messages.jsonl")) {
  return readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
}

// ---- Offline stub data. Deterministic per input, realistic in shape and length. ----

function seedOf(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

const SKY = ["Mostly cloudy", "Heavy rain and thunderstorms", "Scattered showers", "Partly sunny", "Windy with rain", "Light snow", "Patchy fog then sunny"];
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const ALERTS = ["Flood Watch", "Wind Advisory", "Severe Thunderstorm Warning", "Winter Storm Warning", "Heat Advisory", "Coastal Flood Advisory"];

// Shaped like a NOAA forecast: detailed text for two periods plus active alerts. About 300-600 bytes.
function stubWeather(zip) {
  const r = rng(seedOf(zip));
  const p = (a) => a[Math.floor(r() * a.length)];
  const t = 35 + Math.floor(r() * 55);
  const w = 5 + Math.floor(r() * 25);
  const period = (name, temp) =>
    `${name}: ${p(SKY)}. ${temp > 60 ? "High" : "Low"} near ${temp}F. ${p(DIRS)} wind ${w} to ${w + 10} mph, gusts as high as ${w + 20} mph. ` +
    `Chance of precipitation is ${10 * (1 + Math.floor(r() * 9))}%. New rainfall amounts between a quarter and half of an inch possible.`;
  const alerts = Array.from({ length: Math.floor(r() * 3) }, () => p(ALERTS));
  return [period("Tonight", t), period("Tomorrow", t + 8), `ALERTS: ${alerts.length ? [...new Set(alerts)].join("; ") : "none"}`].join("\n");
}

// Shaped like an aprs.fi location answer with comment and path. About 250-350 bytes.
function stubPosition(call) {
  const r = rng(seedOf(call));
  const lat = (25 + r() * 23).toFixed(5);
  const lng = (-123 + r() * 52).toFixed(5);
  const mins = 2 + Math.floor(r() * 50);
  return `${call} at ${lat},${lng} seen ${mins} minutes ago, course ${Math.floor(r() * 360)} deg, speed ${Math.floor(r() * 60)} km/h, ` +
    `altitude ${Math.floor(r() * 900)} m. Comment: ARES EOC net control, monitoring 146.520 simplex. Path: WIDE1-1,WIDE2-1 via digipeater ` +
    `and IGate. Symbol: car. (data: aprs.fi)`;
}

const RAW = {
  WX: (req) => stubWeather(req.zip),
  POS: (req) => stubPosition(req.callsign),
};

// Baseline agent: directAgent with its network sources (NOAA, aprs.fi) replaced by the stub text above.
// HFAsk gets no answer: the baseline has no model and no search.
export async function baselineAgent(req, line) {
  if (req.template === "HFAsk") return null;
  return RAW[req.template] ? RAW[req.template](req) : directAgent(req, line);
}

// Stub HFAsk source: one long answer per question, as a web page read would return it.
async function stubSearch(question) {
  return {
    answer: `For "${question}": follow instructions from local emergency management. Move to higher ground if water is rising, ` +
      "do not drive through flood water, keep a battery radio on, boil or treat water before drinking, and check on neighbours " +
      "who may need help. Shelters are listed by county emergency management and the Red Cross.",
    url: "https://www.ready.gov/floods",
  };
}

// QSOLink stub agent: what a model turn might return before the gateway fits it. Long on purpose.
function qsolinkAgent(callsign) {
  const hfask = hfaskAgent(stubSearch, { mode: MODE, callsign });
  return async (req, line) => {
    switch (req.template) {
      case "WX":
      case "POS":
        return RAW[req.template](req);
      case "EMAIL":
        return `EMAIL QUEUED TO ${req.to} SUBJ ${req.subject}. Body as received: ${req.body}. ` +
          "Held at the gateway and delivered when the outbound path is up.";
      case "MSG":
        return `MSG QUEUED FOR ${req.callsign}: ${req.text}. Held at the gateway until ${req.callsign} checks in.`;
      case "HFAsk":
        return hfask(req, line);
    }
  };
}

// A fresh pair of links per message, seeded from the run seed and message index, so both modes
// face the same channel for the same message.
function linksFor(seed, i) {
  return {
    up: new ThrottledLink({ ...LINK, seed: seed * 100003 + 2 * i }),
    down: new ThrottledLink({ ...LINK, seed: seed * 100003 + 2 * i + 1 }),
  };
}

const keyOf = (reply) => reply.match(/^ERR:\S+(?: \S+)* KEY:(.*?)(?: \S+)?$/)?.[1] ?? null;
const isAnswer = (reply) => !!reply && !reply.startsWith("ERR:") && !reply.startsWith("NO SOURCE");

// The gateway's reply to one line, or null when it sends nothing.
async function gatewayReply(mode, heard, agent, callsign) {
  if (mode === "qsolink") return handle(heard, { agent, callsign, mode: MODE });
  const p = parse(heard);
  if (!p.ok) return null;
  try {
    const text = await agent(p, heard);
    return text ? String(text) : null;
  } catch {
    return null;
  }
}

// One operator request: key a line, wait for the reply, and act on what arrives.
// Nothing heard, or a reply cut by a fade: key the same line again.
// A ghost line: key the line it names when it is the operator's own line repaired;
// when it names the template example (a content error such as a bad ZIP), key the corrected line.
async function session(msg, i, seed, mode, agent, callsign) {
  const { up, down } = linksFor(seed, i);
  let line = msg.line;
  let bytes = 0;
  let ms = 0;
  const replies = [];
  for (let trip = 1; trip <= MAX_ROUND_TRIPS; trip++) {
    const u = await up.send(line);
    bytes += byteLength(line);
    ms += u.ms;
    if (u.status === "dropped") continue;
    const reply = await gatewayReply(mode, u.payload, agent, callsign);
    if (reply === null) continue;
    replies.push(reply);
    const d = await down.send(reply);
    bytes += byteLength(reply);
    ms += d.ms;
    if (d.status !== "delivered") continue;
    if (isAnswer(d.payload)) return { resolved: true, trips: trip, bytes, ms, replies };
    const key = keyOf(d.payload);
    if (key && parse(key).ok) line = Object.values(EXAMPLES).includes(key) ? msg.intended : key;
  }
  return { resolved: false, trips: MAX_ROUND_TRIPS, bytes, ms, replies };
}

// Ghost quality, measured at the gateway with no link: does the first reply to a malformed line
// name a line that parses, and is that line the operator's own line repaired?
async function ghostQuality(messages, agent, callsign) {
  const bad = messages.filter((m) => m.malformed);
  let parses = 0;
  let own = 0;
  for (const m of bad) {
    const key = keyOf(await handle(m.line, { agent, callsign, mode: MODE }));
    if (key && parse(key).ok) parses++;
    if (key && key === m.intended) own++;
  }
  return { malformed: bad.length, keyParsesShare: parses / bad.length, keyIsOwnLineShare: own / bad.length };
}

const share = (rows, pred) => (rows.length ? rows.filter(pred).length / rows.length : 0);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function summarizeRun(rows) {
  const valid = rows.filter((r) => r.expect === "ok");
  const bad = rows.filter((r) => r.expect === "ghost");
  const resolved = rows.filter((r) => r.resolved);
  const replies = rows.flatMap((r) => r.replies);
  const byTemplate = {};
  for (const t of Object.keys(EXAMPLES)) byTemplate[t] = share(rows.filter((r) => r.template === t), (r) => r.resolved);
  return {
    resolvedShare: share(rows, (r) => r.resolved),
    validResolvedShare: share(valid, (r) => r.resolved),
    malformedResolvedShare: share(bad, (r) => r.resolved),
    tripsPerResolved: mean(resolved.map((r) => r.trips)),
    airtimeSecPerRequest: mean(rows.map((r) => r.ms)) / 1000,
    bytesPerRequest: mean(rows.map((r) => r.bytes)),
    repliesWithinBudgetShare: share(replies, (x) => byteLength(x) <= BUDGET),
    repliesEndWithCallsignShare: share(replies, (x) => endsWithCallsign(x, stationCallsign())),
    maxReplyBytes: Math.max(0, ...replies.map(byteLength)),
    resolvedByTemplate: byTemplate,
  };
}

function meanSd(xs) {
  const m = mean(xs);
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) : 0;
  return { mean: m, sd };
}

const METRICS = [
  "resolvedShare",
  "validResolvedShare",
  "malformedResolvedShare",
  "tripsPerResolved",
  "airtimeSecPerRequest",
  "bytesPerRequest",
  "repliesWithinBudgetShare",
  "repliesEndWithCallsignShare",
  "maxReplyBytes",
];

export async function runProof({ runs = SEEDS.length, messages = loadMessages() } = {}) {
  const seeds = SEEDS.slice(0, runs);
  const callsign = stationCallsign();
  const agents = { baseline: baselineAgent, qsolink: qsolinkAgent(callsign) };
  const modes = {};
  for (const [mode, agent] of Object.entries(agents)) {
    const perRun = [];
    for (const seed of seeds) {
      const rows = [];
      for (let i = 0; i < messages.length; i++) {
        rows.push({ ...messages[i], ...(await session(messages[i], i, seed, mode, agent, callsign)) });
      }
      perRun.push({ seed, ...summarizeRun(rows) });
    }
    const stats = {};
    for (const k of METRICS) stats[k] = meanSd(perRun.map((r) => r[k]));
    stats.resolvedByTemplate = {};
    for (const t of Object.keys(EXAMPLES)) stats.resolvedByTemplate[t] = meanSd(perRun.map((r) => r.resolvedByTemplate[t]));
    modes[mode] = { stats, runs: perRun };
  }
  return {
    labels: {
      agent: "Stub. An offline deterministic agent stands in for the model turn; no model and no network are called.",
      link: "Simulated. ThrottledLink runs in process; nothing is transmitted on air.",
      baseline: "The raw source text for each request (directAgent with NOAA and aprs.fi replaced by stub text). No model, so HFAsk gets no answer. No budget fit, no callsign, no ghost lines.",
      qsolink: "handle() from src/gateway.ts with stub WX, POS, EMAIL and MSG text and hfaskAgent() over a stub search answer.",
      operator: `Up to ${MAX_ROUND_TRIPS} round trips per request. After silence or a cut reply the operator keys the same line again. After a ghost line the operator keys the line it names, or the corrected line when it names the template example.`,
    },
    setup: {
      messages: messages.length,
      malformed: messages.filter((m) => m.malformed).length,
      runs: seeds.length,
      seeds,
      link: LINK,
      maxRoundTrips: MAX_ROUND_TRIPS,
      mode: MODE,
      budgetBytes: BUDGET,
      callsign,
    },
    ghostQuality: await ghostQuality(messages, agents.qsolink, callsign),
    modes,
    adaption: await adaptionProof(messages, callsign),
  };
}


// ---- Adaption steps (LANG, squeeze, free-text suggestion, claim check) with a stub model behind a stub fetch. ----
// The stub is faithful for most inputs and sloppy for a fixed share chosen by hash: it drops a number, runs over the limit or
// drops the callsign. The metrics show what the code checks let through, not how good a real model is.

const SLOPPY_SHARE = 0.2;
const FLAG_SHARE = 0.1;
const sloppy = (key, share = SLOPPY_SHARE) => seedOf(key) % 1000 < share * 1000;
// Tagalog words shorter than their English source, so a faithful stub translation never grows a reply that is at the budget.
const TL = [[/\bTonight\b/g, "Gabi"], [/\bTomorrow\b/g, "Bukas"], [/\bMostly cloudy\b/g, "Maulap"], [/\bPartly sunny\b/g, "Araw"], [/\bminutes ago\b/g, "min"], [/\bLight snow\b/g, "Niyebe"]];

// Drops words from the end, keeping any word with a digit, until the text fits.
function dropWords(text, max) {
  const toks = text.split(/\s+/);
  while (byteLength(toks.join(" ")) > max) {
    const i = toks.findLastIndex((t) => !/\d/.test(t));
    if (i < 0) break;
    toks.splice(i, 1);
  }
  return toks.join(" ");
}

function stubModel(intendedByLine) {
  const body = (user, tag) => user.match(new RegExp(`<${tag}>([\\s\\S]*)</${tag}>`))?.[1] ?? "";
  return async (_url, init) => {
    const { model, messages } = JSON.parse(init.body);
    const system = messages[0].content;
    const user = messages[1].content;
    let out;
    if (model === MODELS.translate) {
      const text = body(user, "text");
      const max = Number(system.match(/at most (\d+) bytes/)?.[1]);
      const swapped = TL.reduce((t, [re, w]) => t.replace(re, w), text);
      const k = seedOf(text) % 3;
      if (!sloppy(text)) out = swapped;
      else out = k === 0 ? swapped.replace(/\d+/, "") : k === 1 ? swapped + " ".repeat(1) + "x".repeat(max) : swapped.replace(/ \S+$/, "");
    } else if (model === MODELS.squeeze && system.startsWith("You shorten")) {
      const text = body(user, "text");
      const max = Number(system.match(/at most (\d+) characters/)?.[1]);
      out = sloppy(text) ? text : dropWords(text, max);
    } else if (model === MODELS.suggest) {
      const text = body(user, "text");
      out = intendedByLine.get(text) && !sloppy(text) ? intendedByLine.get(text) : "NONE";
    } else {
      const reply = body(user, "reply");
      out = sloppy(reply, FLAG_SHARE) ? JSON.stringify(["a claim the source does not state"]) : "[]";
    }
    return Response.json({ choices: [{ message: { content: out }, finish_reason: "stop" }] });
  };
}

// Wraps a fetch so the proof can count model calls by step.
function counted(f) {
  const n = { calls: 0 };
  return { n, f: async (...a) => (n.calls++, f(...a)) };
}

export async function adaptionProof(messages, callsign) {
  const intendedByLine = new Map(messages.filter((m) => m.malformed).map((m) => [m.line, m.intended]));
  const { f, n } = counted(stubModel(intendedByLine));
  const ai = createAdaption({ apiKey: "stub", fetch: f });
  const agent = qsolinkAgent(callsign);
  const valid = messages.filter((m) => !m.malformed);
  const opts = { agent, callsign, mode: MODE };

  // The English reply is the one the gateway sends with the same model steps and no LANG suffix.
  const lang = { requests: 0, translated: 0, keptEnglish: 0, within: 0, signed: 0, numbersKept: 0 };
  for (const m of valid.filter((v) => v.template === "WX" || v.template === "POS")) {
    const english = await handle(m.line, { ...opts, adaption: ai });
    const got = await handle(`${m.line} LANG:TL`, { ...opts, adaption: ai });
    lang.requests++;
    if (got === english) lang.keptEnglish++;
    else lang.translated++;
    if (byteLength(got) <= BUDGET) lang.within++;
    if (endsWithCallsign(got, callsign)) lang.signed++;
    if (keepsNumbers(english, got)) lang.numbersKept++;
  }

  const squeeze = { replies: 0, cutToday: 0, cutWithSqueeze: 0, squeezed: 0, numbersKept: 0, bytesSavedMean: 0 };
  let saved = 0;
  for (const m of valid) {
    let source = "";
    const rec = async (req, line) => (source = (await agent(req, line)) ?? "");
    const today = await handle(m.line, { agent: rec, callsign, mode: MODE });
    const raw = source;
    const now = await handle(m.line, { agent: async () => raw, callsign, mode: MODE, adaption: ai });
    squeeze.replies++;
    if (today.includes(CUT_MARK)) squeeze.cutToday++;
    if (now.includes(CUT_MARK)) squeeze.cutWithSqueeze++;
    if (today.includes(CUT_MARK) && !now.includes(CUT_MARK)) {
      squeeze.squeezed++;
      if (keepsNumbers(raw, now)) squeeze.numbersKept++;
      saved += byteLength(raw) - byteLength(now);
    }
  }
  squeeze.bytesSavedMean = squeeze.squeezed ? saved / squeeze.squeezed : 0;

  const suggest = { malformed: 0, freeText: 0, suggested: 0, parses: 0, equalsIntended: 0 };
  for (const m of messages.filter((x) => x.malformed)) {
    suggest.malformed++;
    const today = await handle(m.line, { ...opts });
    if (!/^ERR:(?:NO|UNKNOWN) TEMPLATE /.test(today)) continue;
    suggest.freeText++;
    const got = await handle(m.line, { ...opts, adaption: ai });
    if (got === today) continue;
    suggest.suggested++;
    const key = keyOf(got);
    if (key && parse(key).ok) suggest.parses++;
    if (key === m.intended) suggest.equalsIntended++;
  }

  const claims = { checked: 0, flagged: 0, rewriteUsed: 0, firstSentenceInstead: 0, cutKept: 0 };
  const hf = hfaskAgent(stubSearch, { mode: MODE, callsign });
  for (const m of valid.filter((v) => v.template === "HFAsk")) {
    const req = parse(m.line);
    const base = await hf(req, m.line);
    let verdict = null;
    const probe = { ...ai, flaggedClaims: async (s, r) => (verdict = await ai.flaggedClaims(s, r)) };
    const withAi = await hfaskAgent(stubSearch, { mode: MODE, callsign, adaption: probe })(req, m.line);
    if (verdict === null) { if (withAi === base) claims.cutKept++; continue; }
    claims.checked++;
    if (verdict.length) { claims.flagged++; claims.firstSentenceInstead++; } else claims.rewriteUsed++;
  }

  return {
    labels: {
      model: "Stub. An offline deterministic model behind a stub fetch stands in for the hosted model API; no network is called. About 20% of its rewrites are sloppy (a number dropped, over the limit, or no callsign) and 10% of its claim checks flag a claim. These counts show what the code checks pass, not how good a real model is.",
      models: MODELS,
    },
    lang: { code: "TL", ...lang },
    squeeze,
    suggest,
    claims,
    modelCalls: n.calls,
  };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const PCT = (k) => k.endsWith("Share") || k === "resolvedByTemplate";
const fmt = (k, { mean, sd }) => (PCT(k) ? `${pct(mean)} ± ${pct(sd)}` : `${mean.toFixed(1)} ± ${sd.toFixed(1)}`);

function adaptionMarkdown(a) {
  const n = (x, of) => `${x} of ${of}`;
  return [
    "Adaption steps, measured at the gateway with no link (a stub model; see the label below):",
    "",
    "| Step | Result |",
    "|---|---|",
    `| LANG:${a.lang.code} on WX and POS lines | ${n(a.lang.translated, a.lang.requests)} replies translated, ${a.lang.keptEnglish} stayed English after a failed check; every reply within budget: ${n(a.lang.within, a.lang.requests)}, signed: ${n(a.lang.signed, a.lang.requests)}, every number of the English reply kept: ${n(a.lang.numbersKept, a.lang.requests)} |`,
    `| Squeeze instead of cut | ${n(a.squeeze.cutToday, a.squeeze.replies)} replies are cut today; ${a.squeeze.squeezed} of them fit after a rewrite (every number kept in ${a.squeeze.numbersKept}, ${a.squeeze.bytesSavedMean.toFixed(0)} bytes shorter on average), ${a.squeeze.cutWithSqueeze} still cut |`,
    `| Free text to a template line | ${n(a.suggest.freeText, a.suggest.malformed)} malformed lines are free text; ${a.suggest.suggested} got a suggested line, ${a.suggest.parses} of them parse, ${a.suggest.equalsIntended} are the operator's intended line |`,
    `| Claim check on rewritten HFAsk answers | ${a.claims.checked} rewrites checked, ${a.claims.flagged} flagged and replaced by the source's first sentence, ${a.claims.rewriteUsed} used |`,
    "",
    `Model calls in this run: ${a.modelCalls}. ${a.labels.model}`,
    "",
  ];
}

export function toMarkdown(res) {
  const b = res.modes.baseline.stats;
  const q = res.modes.qsolink.stats;
  const rows = [
    [`Requests answered within ${res.setup.maxRoundTrips} round trips`, "resolvedShare"],
    ["Well-formed requests answered", "validResolvedShare"],
    ["Malformed requests answered", "malformedResolvedShare"],
    ["Round trips per answered request", "tripsPerResolved"],
    ["Airtime per request (s)", "airtimeSecPerRequest"],
    ["Bytes on air per request", "bytesPerRequest"],
    [`Replies within ${res.setup.budgetBytes} bytes`, "repliesWithinBudgetShare"],
    ["Replies ending with the callsign", "repliesEndWithCallsignShare"],
    ["Largest reply (bytes)", "maxReplyBytes"],
  ];
  const g = res.ghostQuality;
  return [
    "# Proof run",
    "",
    `${res.setup.messages} requests (${res.setup.malformed} malformed on purpose), ${res.setup.runs} runs (seeds ${res.setup.seeds.join(", ")}), ` +
      `${res.setup.link.baud} baud, ${pct(res.setup.link.dropRate)} of transmissions lost, fades ${res.setup.link.fadePerByte} per byte. ` +
      "Values are the mean ± sample standard deviation over the runs.",
    "",
    "| Metric | Baseline | QSOLink |",
    "|---|---|---|",
    ...rows.map(([label, k]) => `| ${label} | ${fmt(k, b[k])} | ${fmt(k, q[k])} |`),
    "",
    "Requests answered, by template:",
    "",
    "| Template | Baseline | QSOLink |",
    "|---|---|---|",
    ...Object.keys(q.resolvedByTemplate).map(
      (t) => `| ${t} | ${fmt("resolvedByTemplate", b.resolvedByTemplate[t])} | ${fmt("resolvedByTemplate", q.resolvedByTemplate[t])} |`,
    ),
    "",
    `Ghost lines, measured at the gateway with no link: for ${g.malformed} malformed lines, ${pct(g.keyParsesShare)} of first replies name a line that parses, ` +
      `and ${pct(g.keyIsOwnLineShare)} name the operator's own line repaired.`,
    "",
    ...adaptionMarkdown(res.adaption),
    `- Agent: ${res.labels.agent}`,
    `- Link: ${res.labels.link}`,
    `- Baseline: ${res.labels.baseline}`,
    `- QSOLink: ${res.labels.qsolink}`,
    `- Operator: ${res.labels.operator}`,
    "",
    "Regenerate with `npm run proof:gen` and `npm run proof`.",
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--runs");
  const runs = i > 0 ? Number(process.argv[i + 1]) : SEEDS.length;
  const res = await runProof({ runs });
  writeFileSync(join(HERE, "results.json"), JSON.stringify(res, null, 2) + "\n");
  writeFileSync(join(HERE, "results.md"), toMarkdown(res));
  console.log(toMarkdown(res));
}
