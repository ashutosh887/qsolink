// The operator's session: the exchanges keyed so far, kept in sessionStorage so the home card and the demo console share one log.
import type { Decision, KeyResult, LinkStatus } from "@/lib/console";

export interface Exchange {
  line: string;
  reply: string;
  ghost: boolean;
  status: LinkStatus;
  nextLine: string | null;
  decisions: Decision[];
  bytes: number;
  budget: number;
  callsign: string | null;
  adaption?: "used" | "capped" | null;
}

const KEY = "qsolink-session";
const MAX = 20;
const STATUSES: readonly string[] = ["ok", "lost-up", "cut-up", "lost-down"];

export function toExchange(line: string, r: KeyResult): Exchange {
  return { line, reply: r.status === "lost-up" || r.status === "cut-up" ? "" : r.reply, ghost: r.ghost, status: r.status, nextLine: r.nextLine, decisions: r.decisions, bytes: r.down.bytes, budget: r.budget ?? 256, callsign: r.callsign, adaption: r.adaption };
}

const valid = (x: unknown): x is Exchange => {
  if (typeof x !== "object" || x === null) return false;
  const e = x as Record<string, unknown>;
  return typeof e.line === "string" && typeof e.reply === "string" && typeof e.ghost === "boolean"
    && typeof e.status === "string" && STATUSES.includes(e.status) && Array.isArray(e.decisions) && e.decisions.every((d) => typeof d === "object" && d !== null && typeof (d as Record<string, unknown>).check === "string")
    && typeof e.bytes === "number" && typeof e.budget === "number";
};

export function loadSession(): Exchange[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(valid).slice(-MAX) : [];
  } catch {
    return [];
  }
}

// The first line this browser ever keys gets one automatic re-key when the link spoils it, so a new visitor's first try is not a fade.
const FIRST = "qsolink-first-sent";
export function takeFirstSend(): boolean {
  try {
    if (localStorage.getItem(FIRST)) return false;
    localStorage.setItem(FIRST, "1");
    return true;
  } catch {
    return false;
  }
}

function saveSession(list: readonly Exchange[]): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* private mode: the session lasts until the page closes */ }
}

export function addToSession(ex: Exchange): Exchange[] {
  const next = [...loadSession(), ex].slice(-MAX);
  saveSession(next);
  return next;
}
