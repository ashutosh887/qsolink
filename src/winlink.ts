// Winlink B2F message export: turns the MSG mailbox into plain-text messages with a B2F address header.
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { byteLength } from "./budget.ts";
import { isExerciseText } from "./drill.ts";

export interface StoredMessage { id: string; to: string; text: string; via: string; at: string }

export const SEPARATOR = (i: number, n: number) => `----- QSOLINK WINLINK EXPORT: MESSAGE ${i} OF ${n}, SPLIT HERE -----`;
const MAX_SUBJECT = 128; // B2F: Subject is up to 128 characters
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// Header values are one line of ASCII (B2F headers are ASCII). Control characters go; other non-ASCII becomes "?".
const asciiLine = (s: string) =>
  s.replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").replace(/[^\u0020-\u007E]/gu, "?").replace(/ {2,}/g, " ").trim();

// The body is ASCII too. Control characters other than tab and line breaks go, and every line break becomes CRLF.
const asciiBody = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/[^\u0009\u000A\u000D\u0020-\u007E]/gu, "?")
    .replace(/\r\n|\r|\n/g, "\r\n");

const cutAscii = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max).trimEnd());

// A 12-character [A-Z0-9] Mid, the same for the same message every time (B2F allows up to 12 characters).
export function messageMid(m: Pick<StoredMessage, "id" | "to" | "at">): string {
  const digest = createHash("sha256").update(`${m.id}\n${m.to}\n${m.at}`).digest();
  let n = BigInt("0x" + digest.subarray(0, 12).toString("hex"));
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += ALPHABET[Number(n % 36n)];
    n /= 36n;
  }
  return out;
}

// B2F Date: UTC, YYYY/MM/DD HH:MM. An unreadable time gives the epoch so the message still exports.
export function b2fDate(at: string): string {
  const t = Date.parse(at);
  const d = new Date(Number.isNaN(t) ? 0 : t);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(d.getUTCFullYear(), 4)}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

interface Ics { nr: string; precedence: string; to: string; from: string; dt: string; subject: string; text: string }

// Split on the first " MSG:": MSG radiograms carry no SUBJ, so the first one ends the header and the text may hold more.
// The fields of a stored radiogram: "ICS213 NR3 EMERGENCY TO:W1AW FM:N0CALL DT:281530Z SUBJ:... MSG:...", or null.
export function parseIcs213(text: string): Ics | null {
  if (!text.startsWith("ICS213 ")) return null;
  const at = text.indexOf(" MSG:");
  const head = at >= 0 ? text.slice(0, at) : text;
  const field = (k: string) => new RegExp(`(?:^| )${k}:(\\S+)`).exec(head)?.[1] ?? "";
  return {
    nr: /(?: )NR(\d+)(?= |$)/.exec(head)?.[1] ?? "",
    precedence: /(?: )(EMERGENCY|PRIORITY|WELFARE|ROUTINE)(?= |$)/.exec(head)?.[1] ?? "",
    to: field("TO"), from: field("FM"), dt: field("DT"),
    subject: /(?: )SUBJ:(.*)$/.exec(head)?.[1] ?? "",
    text: at >= 0 ? text.slice(at + 5) : "",
  };
}

function bodyOf(m: StoredMessage): { body: string; subject: string } {
  const ics = parseIcs213(m.text);
  if (!ics) return { body: m.text, subject: `QSOLINK MSG ${m.id}` };
  const lines: (string | false)[] = [
    "ICS-213 GENERAL MESSAGE",
    ics.nr ? `NR: ${ics.nr}` : false,
    ics.precedence ? `PRECEDENCE: ${ics.precedence}` : false,
    `TO: ${ics.to || m.to}`,
    `FROM: ${ics.from || m.via}`,
    ics.dt ? `DATE/TIME: ${ics.dt}` : false,
    ics.subject ? `SUBJECT: ${ics.subject}` : false,
    "",
    "MESSAGE:",
    ics.text,
  ];
  const base = ics.subject || `QSOLINK MSG ${m.id}`;
  return {
    body: lines.filter((l): l is string => l !== false).join("\n"),
    subject: ics.precedence ? `[${ics.precedence}] ${base}` : base,
  };
}

// One message in B2F form: address header, a blank line, the body, then CRLF. Body: is the body's byte length without that CRLF.
export function formatMessage(m: StoredMessage, station = ""): string {
  const { body: raw, subject: rawSubject } = bodyOf(m);
  const exercise = isExerciseText(m.text);
  const subject = cutAscii(asciiLine(`${exercise ? "EXERCISE - " : ""}${rawSubject}`), MAX_SUBJECT) || `QSOLINK MSG ${asciiLine(m.id)}`;
  const body = asciiBody(raw) || "(empty)"; // B2F forbids an empty body
  const call = asciiLine(m.via).toUpperCase().replace(/ /g, "") || asciiLine(station).toUpperCase().replace(/ /g, "") || "N0CALL";
  const to = asciiLine(m.to).toUpperCase().replace(/ /g, "") || "UNKNOWN";
  const charset = "ISO-8859-1"; // the body is ASCII, which is the same in ISO-8859-1
  const header = [
    `Mid: ${messageMid(m)}`,
    `Date: ${b2fDate(m.at)}`,
    "Type: Private",
    `From: ${call}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `Mbo: ${call}`,
    `Body: ${byteLength(body)}`,
    "Content-Transfer-Encoding: 8bit",
    `Content-Type: text/plain; charset=${charset}`,
  ];
  return header.join("\r\n") + "\r\n\r\n" + body + "\r\n";
}

// The mailbox file as messages, oldest first. A missing file is an empty mailbox; a bad line or a wrong shape is skipped.
export function readStored(file: string): StoredMessage[] {
  let text: string;
  try { text = readFileSync(file, "utf8"); } catch { return []; }
  const out: StoredMessage[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const v: unknown = JSON.parse(line);
      if (v === null || typeof v !== "object") continue;
      const o = v as Record<string, unknown>;
      if (typeof o.id !== "string" || typeof o.text !== "string") continue;
      out.push({ id: o.id, to: typeof o.to === "string" ? o.to : "", text: o.text, via: typeof o.via === "string" ? o.via : "", at: typeof o.at === "string" ? o.at : "" });
    } catch { /* skip */ }
  }
  return out;
}

// Every message joined with a plain separator line, or only the one with id `only` (no separator, so it is a single B2F message).
export function exportWinlink(messages: StoredMessage[], station = "", only?: string): string {
  const pick = only === undefined ? messages : messages.filter((m) => m.id === only);
  if (only !== undefined) return pick[0] ? formatMessage(pick[0], station) : "";
  return pick.map((m, i) => `${SEPARATOR(i + 1, pick.length)}\r\n${formatMessage(m, station)}`).join("");
}

// The export is for the station's own operator, because the mailbox holds other people's traffic. Never on Vercel.
// With QSOLINK_EXPORT_TOKEN set, only a matching bearer token is let in. Without it, only a direct loopback client:
// a forwarded request (a proxy or tunnel on the same host) or a Host header that is not loopback (DNS rebinding) is refused.
export function exportAllowed(
  remote: string | undefined,
  headers: { authorization?: string; host?: string; "x-forwarded-for"?: string | string[]; forwarded?: string },
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.VERCEL) return false;
  const token = env.QSOLINK_EXPORT_TOKEN;
  if (token) {
    const got = Buffer.from(headers.authorization ?? "");
    const want = Buffer.from(`Bearer ${token}`);
    return got.length === want.length && timingSafeEqual(got, want);
  }
  if (headers["x-forwarded-for"] !== undefined || headers.forwarded !== undefined) return false;
  const host = (headers.host ?? "").replace(/:\d+$/, "").toLowerCase();
  const loopHost = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  return loopHost && (remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1");
}
