// Proof runner: the 200-line set, 5 seeded runs, two modes over the same simulated 300-baud link.
//   baseline: raw directAgent text sent down the link. No hooks, no compression, no budget fit, no ghost lines.
//   qsolink:  handle() from src/gateway.ts with an offline stub agent (plus src/hfask.ts when present).
// Everything is offline and deterministic. The agent is a stub and the link is simulated; results say so.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { handle } from "../src/gateway.ts";
import { directAgent } from "../src/agents.ts";
import { parse, EXAMPLES } from "../src/templates.ts";
import { byteLength, budgetFor, DEFAULT_MODE } from "../src/budget.ts";
import { ThrottledLink, rng } from "../src/transport.ts";
import { endsWithCallsign, stationCallsign } from "../src/part97.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODE = DEFAULT_MODE;
const BUDGET = budgetFor(MODE);
const LINK = { baud: 300, dropRate: 0.05, fadeRate: 0.08 };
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
// EMAIL/MSG/HFAsk go through directAgent unchanged; those branches make no network calls.
export async function baselineAgent(req, line) {
  return RAW[req.template] ? RAW[req.template](req) : directAgent(req, line);
}

// QSOLink stub agent: what a model turn might return before the gateway fits it. Long on purpose.
async function makeQsolinkAgent() {
  let hfask = null;
  if (existsSync(join(HERE, "../src/hfask.ts"))) {
    const m = await import("../src/hfask.ts");
    hfask = m.hfaskAgent(m.staticSearch, { mode: MODE, callsign: stationCallsign() });
  }
  const agent = async (req, line) => {
    switch (req.template) {
      case "WX":
      case "POS":
        return RAW[req.template](req);
      case "EMAIL":
        return `EMAIL QUEUED TO ${req.to} SUBJ ${req.subject}. Body as received: ${req.body}. ` +
          `Relayed through the gateway mail queue and will be delivered as soon as the outbound path is up. Delivery receipt will not be sent over the air.`;
      case "MSG":
        return `MSG QUEUED FOR ${req.callsign}: ${req.text}. Held at the gateway until ${req.callsign} checks in or is heard on the net. ` +
          `Message will be read on the next scheduled net if not collected.`;
      case "HFAsk":
        if (hfask) return hfask(req, line);
        return `Stub answer for "${req.question}". Follow local emergency management instructions. SRC:ready.gov`;
    }
  };
  return { agent, hfaskSource: hfask ? "src/hfask.ts hfaskAgent(staticSearch)" : "inline stub" };
}

// ---- One message over the link. ----

// A fresh link per message, seeded from the run seed and message index, so both modes see
// the same channel for the same message regardless of what earlier replies looked like.
function linksFor(seed, i) {
  return {
    up: new ThrottledLink({ ...LINK, seed: seed * 100003 + 2 * i }),
    down: new ThrottledLink({ ...LINK, seed: seed * 100003 + 2 * i + 1 }),
  };
}

function isGhostFor(reply) {
  // Exactly one ghost line that names a valid next line to key.
  if ((reply.match(/ERR:/g) ?? []).length !== 1 || !reply.startsWith("ERR:")) return false;
  const m = reply.match(/ KEY:(\S+)/);
  return !!m && Object.values(EXAMPLES).includes(m[1]) && parse(m[1]).ok;
}

function isUsable(reply) {
  return !!reply && !reply.startsWith("ERR:") && !reply.startsWith("NO SOURCE");
}

async function oneMessage(msg, i, seed, mode, agent, callsign) {
  const { up, down } = linksFor(seed, i);
  const upRes = await up.send(msg.line);
  const upBytes = byteLength(msg.line);
  let reply = null;
  if (upRes.status !== "dropped") {
    const heard = upRes.payload;
    if (mode === "qsolink") {
      reply = await handle(heard, { agent, callsign, mode: MODE });
    } else {
      const p = parse(heard);
      if (p.ok) {
        try { reply = await agent(p, heard); } catch { reply = null; }
      }
      if (reply) reply = String(reply); // sent as-is: no fit, no callsign, no compression
    }
  }
  let downRes = null;
  let downBytes = 0;
  if (reply) {
    downRes = await down.send(reply);
    downBytes = byteLength(reply);
  }
  const received = downRes && downRes.status === "delivered" ? downRes.payload : null;
  return {
    id: msg.id,
    template: msg.template,
    expect: msg.expect,
    upStatus: upRes.status,
    downStatus: downRes ? downRes.status : "none",
    bytes: upBytes + downBytes,
    airtimeMs: upRes.ms + (downRes ? downRes.ms : 0),
    reply,
    usable: msg.expect === "ok" && received !== null && isUsable(received),
    ghostOk: msg.expect === "ghost" && received !== null && isGhostFor(received),
    withinBudget: reply !== null ? byteLength(reply) <= BUDGET : null,
    endsWithCallsign: reply !== null ? endsWithCallsign(reply, callsign) : null,
  };
}

function share(rows, pred) {
  return rows.length ? rows.filter(pred).length / rows.length : 0;
}

function summarizeRun(rows) {
  const valid = rows.filter((r) => r.expect === "ok");
  const bad = rows.filter((r) => r.expect === "ghost");
  const replied = rows.filter((r) => r.reply !== null);
  const perTemplate = {};
  for (const t of Object.keys(EXAMPLES)) perTemplate[t] = share(valid.filter((r) => r.template === t), (r) => r.usable);
  return {
    meanBytesPerRoundTrip: rows.reduce((s, r) => s + r.bytes, 0) / rows.length,
    meanAirtimeSecPerRoundTrip: rows.reduce((s, r) => s + r.airtimeMs, 0) / rows.length / 1000,
    validUsableShare: share(valid, (r) => r.usable),
    malformedGhostShare: share(bad, (r) => r.ghostOk),
    repliesWithinBudgetShare: share(replied, (r) => r.withinBudget),
    repliesEndWithCallsignShare: share(replied, (r) => r.endsWithCallsign),
    repliesSent: replied.length,
    maxReplyBytes: Math.max(0, ...replied.map((r) => byteLength(r.reply))),
    validUsableByTemplate: perTemplate,
  };
}

function meanSd(xs) {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1)) : 0;
  return { mean, sd };
}

const METRICS = [
  "meanBytesPerRoundTrip",
  "meanAirtimeSecPerRoundTrip",
  "validUsableShare",
  "malformedGhostShare",
  "repliesWithinBudgetShare",
  "repliesEndWithCallsignShare",
  "maxReplyBytes",
];

export async function runProof({ runs = SEEDS.length, messages = loadMessages() } = {}) {
  const seeds = SEEDS.slice(0, runs);
  const callsign = stationCallsign();
  const { agent: qAgent, hfaskSource } = await makeQsolinkAgent();
  const modes = { baseline: baselineAgent, qsolink: qAgent };
  const out = {};
  for (const [mode, agent] of Object.entries(modes)) {
    const perRun = [];
    for (const seed of seeds) {
      const rows = [];
      for (let i = 0; i < messages.length; i++) rows.push(await oneMessage(messages[i], i, seed, mode, agent, callsign));
      perRun.push({ seed, ...summarizeRun(rows) });
    }
    const stats = {};
    for (const k of METRICS) stats[k] = meanSd(perRun.map((r) => r[k]));
    stats.validUsableByTemplate = {};
    for (const t of Object.keys(EXAMPLES)) stats.validUsableByTemplate[t] = meanSd(perRun.map((r) => r.validUsableByTemplate[t]));
    out[mode] = { stats, runs: perRun };
  }
  return {
    labels: {
      agent: "STUB. Offline deterministic agent; no model and no network were called.",
      link: "SIMULATED. ThrottledLink in-process; nothing transmitted on air.",
      baselineAgent: "directAgent from src/agents.ts with NOAA and aprs.fi replaced by stub text; no hooks, no compression, no budget fit, no ghost lines",
      qsolinkAgent: `handle() from src/gateway.ts with stub WX/POS/EMAIL/MSG text; HFAsk via ${hfaskSource}`,
    },
    setup: {
      messages: messages.length,
      malformed: messages.filter((m) => m.malformed).length,
      runs: seeds.length,
      seeds,
      link: { ...LINK, perMessageSeed: "up = seed*100003 + 2*i, down = up + 1 (i = message index)" },
      mode: MODE,
      budgetBytes: BUDGET,
      callsign,
      definitions: {
        meanBytesPerRoundTrip: "uplink bytes keyed + downlink reply bytes sent, averaged over all 200 messages",
        validUsableShare: "valid lines whose single reply arrived intact and is not an error (no follow-up needed)",
        malformedGhostShare: "malformed lines whose single reply arrived intact and is exactly one ghost line naming a valid next line",
        repliesWithinBudgetShare: `replies sent whose size is <= ${BUDGET} bytes`,
        repliesEndWithCallsignShare: "replies sent that end with the station callsign (47 CFR 97.119(a))",
        sd: "sample standard deviation over runs",
      },
    },
    modes: out,
  };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const fmt = (k, { mean, sd }) =>
  k.endsWith("Share") || k.startsWith("validUsableBy") ? `${pct(mean)} ± ${pct(sd)}` : `${mean.toFixed(1)} ± ${sd.toFixed(1)}`;

export function toMarkdown(res) {
  const b = res.modes.baseline.stats;
  const q = res.modes.qsolink.stats;
  const rows = [
    ["Mean bytes per round trip (up + down)", "meanBytesPerRoundTrip"],
    ["Mean airtime per round trip at 300 baud (s)", "meanAirtimeSecPerRoundTrip"],
    ["Valid lines answered, no follow-up", "validUsableShare"],
    ["Malformed lines answered with one usable ghost line", "malformedGhostShare"],
    [`Replies within ${res.setup.budgetBytes} bytes`, "repliesWithinBudgetShare"],
    ["Replies ending with the callsign", "repliesEndWithCallsignShare"],
    ["Largest reply (bytes)", "maxReplyBytes"],
  ];
  const lines = [
    "# QSOLink proof run",
    "",
    `**Agent: ${res.labels.agent}**`,
    `**Link: ${res.labels.link}**`,
    "",
    `${res.setup.messages} messages (${res.setup.malformed} malformed on purpose), ${res.setup.runs} runs (seeds ${res.setup.seeds.join(", ")}), ` +
      `${res.setup.link.baud} baud, drop ${res.setup.link.dropRate}, fade ${res.setup.link.fadeRate} each way. Values are mean ± sample SD over runs.`,
    "",
    "| Metric | Baseline | QSOLink |",
    "|---|---|---|",
    ...rows.map(([label, k]) => `| ${label} | ${fmt(k, b[k])} | ${fmt(k, q[k])} |`),
    "",
    "Valid lines answered, by template:",
    "",
    "| Template | Baseline | QSOLink |",
    "|---|---|---|",
    ...Object.keys(q.validUsableByTemplate).map(
      (t) => `| ${t} | ${fmt("validUsableBy", b.validUsableByTemplate[t])} | ${fmt("validUsableBy", q.validUsableByTemplate[t])} |`,
    ),
    "",
    `- Baseline: ${res.labels.baselineAgent}.`,
    `- QSOLink: ${res.labels.qsolinkAgent}.`,
    "- Drops and fades hit both modes identically per message; a reply that is cut or dropped on the way down counts as not answered.",
    "- Regenerate with `npm run proof:gen` and `npm run proof`.",
    "",
  ];
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--runs");
  const runs = i > 0 ? Number(process.argv[i + 1]) : SEEDS.length;
  const res = await runProof({ runs });
  writeFileSync(join(HERE, "results.json"), JSON.stringify(res, null, 2) + "\n");
  writeFileSync(join(HERE, "results.md"), toMarkdown(res));
  console.log(toMarkdown(res));
}
