// After-action report: markdown counts and an ICS-213 style message list from the traffic log and the MSG mailbox.
import { open } from "node:fs/promises";
import { budgetFor, modeFromEnv } from "./budget.ts";
import { isBusiness } from "./part97.ts";

export const MAX_REPORT_LINE = 120; // bytes per line, so the report reads on a narrow terminal or a slow link
export const DEFAULT_LIMIT = 200;
export const MAX_LIMIT = 1000;
const ROW_BYTES = 2048; // generous size of one traffic row, so `limit` rows fit the tail that is read
const MAILBOX_BYTES = 1_048_576;
const TEMPLATES = ["WX", "POS", "EMAIL", "MSG", "HFAsk", "UNKNOWN"];
const MAX_MESSAGES = 25;

export interface ReportInput {
  rows: unknown[]; // parsed lines of data/traffic.jsonl, oldest first; any shape, bad entries are skipped
  messages: unknown[]; // parsed lines of the MSG mailbox, oldest first
  callsign: string;
  budget?: number;
  now?: Date;
}

// Plain text only: control, bidi and markup characters go, so a logged value cannot inject markdown or HTML.
export function clean(value: unknown, max = 60): string {
  const s = typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  const out = s.replace(/[^\p{L}\p{N} .,:;?/@=+'"-]/gu, " ").replace(/\s+/g, " ").trim();
  return cut(out, max);
}

// Cut to at most `max` bytes without splitting a character.
function cut(s: string, max: number): string {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = "";
  for (const ch of s) {
    if (enc.encode(out + ch).length > max) break;
    out += ch;
  }
  return out.trimEnd();
}

const pct = (n: number, d: number) => (d === 0 ? "0.0" : (Math.round((n / d) * 1000) / 10).toFixed(1));
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

// The ICS-213 header fields of a stored radiogram ("ICS213 NR3 EMERGENCY TO:W1AW FM:N0CALL DT:281530Z SUBJ:... MSG:..."), or null.
function ics213(text: string): { nr: string; precedence: string; to: string; from: string; dt: string; bodyBytes: number } | null {
  if (!text.startsWith("ICS213 ")) return null;
  const head = text.slice(0, text.indexOf(" MSG:") >= 0 ? text.indexOf(" MSG:") : text.length);
  const body = text.indexOf(" MSG:") >= 0 ? text.slice(text.indexOf(" MSG:") + 5) : "";
  const field = (k: string) => new RegExp(`(?:^| )${k}:(\\S+)`).exec(head)?.[1] ?? "-";
  const safe = (v: string) => clean(v, 20).replace(/ /g, "") || "-";
  return {
    nr: /(?:^| )(NR\d+)(?= )/.exec(head)?.[1] ?? "-",
    precedence: /(?:^| )(EMERGENCY|PRIORITY|WELFARE|ROUTINE)(?= )/.exec(head)?.[1] ?? "ROUTINE",
    to: safe(field("TO")), from: safe(field("FM")), dt: safe(field("DT")),
    bodyBytes: new TextEncoder().encode(body).length,
  };
}

// Builds the report. Never throws; every line is at most MAX_REPORT_LINE bytes; the last line ends with the callsign.
export function buildReport(input: ReportInput): string {
  const budget = input.budget ?? budgetFor(modeFromEnv());
  const call = clean(input.callsign, 16).replace(/ /g, "") || "N0CALL";
  const byTemplate: Record<string, number> = Object.fromEntries(TEMPLATES.map((t) => [t, 0]));
  let total = 0, ok = 0, ghosts = 0, rejected = 0, part97 = 0, fit = 0, bytes = 0, max = 0, skipped = 0;
  let first = "", last = "";
  const rows = Array.isArray(input.rows) ? input.rows : [];
  for (const r of rows) {
    if (!isObj(r)) { skipped += 1; continue; }
    total += 1;
    const t = typeof r.template === "string" && TEMPLATES.includes(r.template) ? r.template : "UNKNOWN";
    byTemplate[t] += 1;
    if (r.status === "ok") ok += 1;
    else if (r.status === "rejected") rejected += 1;
    else ghosts += 1;
    if (r.status !== "ok" && typeof r.ghost === "string" && r.ghost.startsWith("ERR:PART97")) part97 += 1;
    const b = count(r.bytes);
    bytes += b;
    max = Math.max(max, b);
    if (b <= budget) fit += 1;
    const time = typeof r.time === "string" && !Number.isNaN(Date.parse(r.time)) ? new Date(r.time).toISOString() : "";
    if (time) { first ||= time; last = time; }
  }

  const stored = (Array.isArray(input.messages) ? input.messages : []).flatMap((m) => {
    if (!isObj(m) || typeof m.text !== "string") return [];
    const f = ics213(m.text);
    return f ? [{ id: clean(m.id, 12), at: clean(m.at, 24), ...f }] : [];
  });
  const shown = stored.slice(-MAX_MESSAGES);

  const lines: string[] = [
    "# QSOLink after-action report",
    "",
    `Generated: ${(input.now ?? new Date()).toISOString()}`,
    `Window: ${first || "none"} to ${last || "none"}`,
    "",
    "## Traffic",
    `- Lines handled: ${total}`,
    ...TEMPLATES.filter((t) => t !== "UNKNOWN" || byTemplate.UNKNOWN > 0).map((t) => `- ${t}: ${byTemplate[t]}`),
    ...(skipped ? [`- Log entries skipped: ${skipped}`] : []),
    "",
    "## Outcomes",
    `- Answered: ${ok}`,
    `- Ghost lines (next line named): ${ghosts}`,
    `- Refused by the poller: ${rejected}`,
    `- Part 97 refusals: ${part97}`,
    `- Ghost-line rate: ${pct(ghosts + rejected, total)}%`,
    "",
    "## Byte budget",
    `- Budget per reply: ${budget} bytes`,
    `- Replies within budget: ${fit} of ${total} (${pct(fit, total)}%)`,
    `- Largest reply: ${max} bytes`,
    `- Average reply: ${total ? Math.round(bytes / total) : 0} bytes`,
    "",
    "## Messages (ICS-213 header fields)",
    ...(shown.length === 0 ? ["- None stored"] : shown.map((m) => {
      const subj = `${m.nr} ${m.precedence} to ${m.to} from ${m.from} ${m.dt}`;
      const text = `- ${m.id || "M?"} ${subj} (${m.bodyBytes} body bytes)`;
      return isBusiness(text) ? `- ${m.id || "M?"} withheld` : text;
    })),
    ...(stored.length > shown.length ? [`- ${stored.length - shown.length} older messages not listed`] : []),
    "",
  ].map((l) => cut(l, MAX_REPORT_LINE));
  return `${lines.join("\n")}\n73 DE ${call}`;
}

// Only the last `maxBytes` of the file are read, so a log that grows for months costs the same to report on. A cut first
// line is dropped.
async function readJsonl(file: string | undefined, maxBytes: number): Promise<unknown[]> {
  if (!file) return [];
  const fh = await open(file, "r").catch(() => null);
  if (!fh) return [];
  let text = "";
  try {
    const { size } = await fh.stat();
    const start = Math.max(0, size - maxBytes);
    const buf = Buffer.alloc(size - start);
    await fh.read(buf, 0, buf.length, start);
    text = buf.toString("utf8");
    if (start > 0) text = text.slice(text.indexOf("\n") + 1);
  } catch { text = ""; } finally { await fh.close(); }
  return text.split("\n").filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l) as unknown]; } catch { return []; }
  });
}

// Reads the newest `limit` traffic rows and the mailbox, then builds the report. Missing files give an empty report.
export async function readReport(opts: { traffic?: string; mailbox?: string; callsign: string; limit?: number }): Promise<string> {
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? DEFAULT_LIMIT) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const [rows, messages] = await Promise.all([readJsonl(opts.traffic, limit * ROW_BYTES), readJsonl(opts.mailbox, MAILBOX_BYTES)]);
  return buildReport({ rows: rows.slice(-limit), messages, callsign: opts.callsign });
}
