// Traffic row format for data/traffic.jsonl. One JSON object per line.
//
// { time, callsign, template, bytes, lineBytes, ghost, status, file }
//   time      ISO 8601 UTC string, when the reply was written
//   callsign  operator callsign taken from the inbox file name, or "UNKNOWN"
//   template  WX | POS | EMAIL | MSG | HFAsk, or "UNKNOWN" when the line fits none
//   bytes     UTF-8 byte length of the reply written to the outbox
//   lineBytes UTF-8 byte length of the operator line
//   ghost     the ghost line (the next line to key) when the reply is a failure, else null
//   status    "ok" | "ghost" | "rejected"
//   file      inbox file name

export const TEMPLATES = ["WX", "POS", "EMAIL", "MSG", "HFAsk"];
export const STATUSES = ["ok", "ghost", "rejected"];
export const ROW_FIELDS = ["time", "callsign", "template", "bytes", "lineBytes", "ghost", "status", "file"];

const OPERATOR = /^([A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z])(?:[-_.].*)?$/i;

export function byteLength(s) {
  return Buffer.byteLength(s, "utf8");
}

// Template name from the head of the line, matched case-insensitively. "UNKNOWN" when it is not one of the five.
export function templateOf(line) {
  const head = String(line).trim().split(":", 1)[0];
  return TEMPLATES.find((t) => t.toLowerCase() === head.toLowerCase()) ?? "UNKNOWN";
}

// "W1AW.txt", "w1aw-7_0930.txt" and "W1AW_20261128.txt" all give the operator callsign.
export function callsignFromFile(file) {
  const stem = String(file).replace(/\.[^.]*$/, "");
  const m = OPERATOR.exec(stem);
  return m ? m[1].toUpperCase() : "UNKNOWN";
}

// The next line to key, from a gateway reply shaped "ERR:<REASON> KEY:<line> <CALLSIGN>".
export function ghostLine(reply, nextLine) {
  if (typeof nextLine === "string" && nextLine) return nextLine;
  const i = reply.indexOf(" KEY:");
  if (i >= 0) {
    const tail = reply.slice(i + 5).trim();
    const sp = tail.lastIndexOf(" ");
    return sp > 0 ? tail.slice(0, sp) : tail;
  }
  return reply.startsWith("ERR:") ? reply : null;
}

export function makeRow({ time, file, line, reply, nextLine = null, rejected = false }) {
  const isErr = rejected || reply.startsWith("ERR:");
  return {
    time: new Date(time).toISOString(),
    callsign: callsignFromFile(file),
    template: templateOf(line),
    bytes: byteLength(reply),
    lineBytes: byteLength(line),
    ghost: isErr ? ghostLine(reply, nextLine) : null,
    status: rejected ? "rejected" : isErr ? "ghost" : "ok",
    file,
  };
}

export function rowProblems(row) {
  if (row === null || typeof row !== "object" || Array.isArray(row)) return ["not an object"];
  const out = [];
  for (const k of Object.keys(row)) if (!ROW_FIELDS.includes(k)) out.push(`unknown field ${k}`);
  for (const k of ROW_FIELDS) if (!(k in row)) out.push(`missing ${k}`);
  if (out.length) return out;
  if (typeof row.time !== "string" || Number.isNaN(Date.parse(row.time)) || new Date(row.time).toISOString() !== row.time) out.push("time must be ISO 8601 UTC");
  if (typeof row.callsign !== "string" || !(row.callsign === "UNKNOWN" || OPERATOR.test(row.callsign))) out.push("bad callsign");
  if (row.template !== "UNKNOWN" && !TEMPLATES.includes(row.template)) out.push("bad template");
  for (const k of ["bytes", "lineBytes"]) if (!Number.isInteger(row[k]) || row[k] < 0) out.push(`${k} must be a non-negative integer`);
  if (row.ghost !== null && typeof row.ghost !== "string") out.push("ghost must be a string or null");
  if (!STATUSES.includes(row.status)) out.push("bad status");
  if ((row.status === "ok") !== (row.ghost === null)) out.push("ghost must be null exactly when status is ok");
  if (typeof row.file !== "string" || !row.file) out.push("bad file");
  return out;
}

export function isValidRow(row) {
  return rowProblems(row).length === 0;
}

export function toJsonl(row) {
  return JSON.stringify(row) + "\n";
}

// Parse a traffic.jsonl body. Lines that are not valid rows are skipped, so a torn write cannot break the dashboard.
export function parseJsonl(text) {
  const rows = [];
  for (const l of text.split("\n")) {
    if (!l.trim()) continue;
    try {
      const r = JSON.parse(l);
      if (isValidRow(r)) rows.push(r);
    } catch {
      // torn line
    }
  }
  return rows;
}

// Totals shown above the dashboard table. avgBytes is the mean reply size, rounded.
export function summarize(rows) {
  const byTemplate = Object.fromEntries([...TEMPLATES, "UNKNOWN"].map((t) => [t, 0]));
  let bytes = 0;
  let ghosts = 0;
  for (const r of rows) {
    byTemplate[r.template] += 1;
    bytes += r.bytes;
    if (r.status !== "ok") ghosts += 1;
  }
  return { total: rows.length, ghosts, avgBytes: rows.length ? Math.round(bytes / rows.length) : 0, byTemplate };
}
