// Hourly net log: counts gateway traffic since the last entry into data/net-log.jsonl and data/net-log.txt.
// Every number comes from code over data/traffic.jsonl and data/outbox/. No model is involved.
//
// Entry: { time, from, to, total, byTemplate, ok, ghosts, rejected, ghostRatePct, bytes, avgBytes, maxBytes,
//          budget, budgetUsePct, overBudget, cached, failures, topFailure }
//   from, to      window as ISO strings: rows with from <= time < to. The next window starts at this to.
//   ghosts        replies the gateway sent that start with ERR:
//   rejected      lines the poller refused itself
//   ghostRatePct  (ghosts + rejected) / total * 100, one decimal
//   budget        byte budget for one reply (QSOLINK_BUDGET_BYTES if set, else the table value for QSOLINK_MODE; hf300 is 256)
//   budgetUsePct  bytes / (total * budget) * 100, one decimal
//   cached        ok replies that start with "CACHED <age>:" (NOAA outage replay)
//   failures      count per reason, from the ERR: text of each failed reply
//   topFailure    { reason, count } with the highest count (ties: first alphabetically), or null
import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { TEMPLATES, parseJsonl } from "./traffic.mjs";

export const HOUR_MS = 3_600_000;
// Mirror of BUDGETS in ../src/budget.ts. This app installs on its own, so it cannot import the gateway's table;
// test/netlog.test.mjs fails if the two differ.
export const MODE_BUDGETS = { hf300: 256, hf1200: 1024, vara: 4096 };
export const DEFAULT_MODE = "hf300";
export const DEFAULT_BUDGET = MODE_BUDGETS[DEFAULT_MODE];

// Budget for a QSOLINK_MODE value; an unset or unknown mode gives the default mode's budget.
export function budgetForMode(mode) {
  return Object.hasOwn(MODE_BUDGETS, mode ?? "") ? MODE_BUDGETS[mode] : DEFAULT_BUDGET;
}
const CACHED = /^CACHED \d+[MHD]:/;

const pct = (n, d) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

// "ERR:BAD ZIP KEY:WX:97035 N0CALL" gives "BAD ZIP". The trailing callsign and the drill EXERCISE marker are not part of the reason.
// A reply that is missing gives "UNKNOWN".
export function failureReason(reply) {
  if (typeof reply !== "string" || !reply.startsWith("ERR:")) return "UNKNOWN";
  const body = reply.slice(4).trim();
  const i = body.indexOf(" KEY:");
  let reason = i >= 0 ? body.slice(0, i) : body.replace(/\s+(?=[A-Z0-9]*\d)[A-Z0-9]{3,7}$/, "");
  reason = reason.replace(/\s+EXERCISE$/, "").trim();
  return reason || "UNKNOWN";
}

// rows: valid traffic rows already inside the window. replies: Map of row.file to the reply text from data/outbox/.
export function computeNetLog({ rows, replies = new Map(), from, to, budget = DEFAULT_BUDGET }) {
  const byTemplate = Object.fromEntries([...TEMPLATES, "UNKNOWN"].map((t) => [t, 0]));
  const failures = {};
  let ok = 0, ghosts = 0, rejected = 0, bytes = 0, maxBytes = 0, overBudget = 0, cached = 0;
  for (const r of rows) {
    byTemplate[r.template] += 1;
    bytes += r.bytes;
    maxBytes = Math.max(maxBytes, r.bytes);
    if (r.bytes > budget) overBudget += 1;
    if (r.status === "ok") {
      ok += 1;
      if (CACHED.test(replies.get(r.file) ?? "")) cached += 1;
    } else {
      if (r.status === "ghost") ghosts += 1;
      else rejected += 1;
      const reason = failureReason(replies.get(r.file));
      failures[reason] = (failures[reason] ?? 0) + 1;
    }
  }
  const [reason, count] = Object.entries(failures).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  const total = rows.length;
  return {
    time: new Date(to).toISOString(),
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    total,
    byTemplate,
    ok,
    ghosts,
    rejected,
    ghostRatePct: pct(ghosts + rejected, total),
    bytes,
    avgBytes: total ? Math.round(bytes / total) : 0,
    maxBytes,
    budget,
    budgetUsePct: pct(bytes, total * budget),
    overBudget,
    cached,
    failures,
    topFailure: reason === undefined ? null : { reason, count },
  };
}

// The after-action text. Plain sentences so the keeper agent can quote it.
export function renderSummary(e) {
  const t = Object.entries(e.byTemplate).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "none";
  return [
    `QSOLink net log, ${e.from} to ${e.to} (simulated link, nothing transmitted on air)`,
    `Messages: ${e.total} (${t})`,
    `Answered ${e.ok}, ghost lines ${e.ghosts}, refused by the poller ${e.rejected}. Ghost-line rate ${e.ghostRatePct}%.`,
    `Reply bytes: average ${e.avgBytes}, largest ${e.maxBytes}, budget ${e.budget} per reply. Budget use ${e.budgetUsePct}%. Over budget: ${e.overBudget}.`,
    `Cached weather replies: ${e.cached}.`,
    e.topFailure ? `Top failure: ${e.topFailure.reason} (${e.topFailure.count}).` : "Top failure: none.",
    "",
  ].join("\n");
}

export function parseNetLog(text) {
  const out = [];
  for (const l of text.split("\n")) {
    if (!l.trim()) continue;
    try {
      const e = JSON.parse(l);
      if (e && typeof e === "object" && Number.isInteger(e.total) && typeof e.to === "string") out.push(e);
    } catch {
      // torn line
    }
  }
  return out;
}

// Reads the logs, writes one entry for the window since the last entry (or the last hour on the first run).
// An empty window writes nothing, so a quiet gateway does not fill the log.
export async function writeNetLog({ data, outbox, now = Date.now(), budget = DEFAULT_BUDGET }) {
  await mkdir(data, { recursive: true });
  const prior = parseNetLog(await readFile(join(data, "net-log.jsonl"), "utf8").catch(() => ""));
  const from = prior.length ? Date.parse(prior[prior.length - 1].to) : now - HOUR_MS;
  const rows = parseJsonl(await readFile(join(data, "traffic.jsonl"), "utf8").catch(() => "")).filter((r) => {
    const t = Date.parse(r.time);
    return t >= from && t < now;
  });
  if (rows.length === 0) return { written: false, total: 0 };
  const replies = new Map();
  for (const r of rows) {
    if (r.status === "ok" && r.template !== "WX") continue; // only failures and cached weather need the reply text
    const text = await readFile(join(outbox, r.file), "utf8").catch(() => null);
    if (text !== null) replies.set(r.file, text.trim());
  }
  const entry = computeNetLog({ rows, replies, from, to: now, budget });
  await appendFile(join(data, "net-log.jsonl"), JSON.stringify(entry) + "\n");
  const tmp = join(data, "net-log.txt.tmp");
  await writeFile(tmp, renderSummary(entry));
  await rename(tmp, join(data, "net-log.txt"));
  return { written: true, total: entry.total, ghostRatePct: entry.ghostRatePct, cached: entry.cached, topFailure: entry.topFailure };
}
