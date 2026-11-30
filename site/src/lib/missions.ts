// Guided missions for the radio room: each loads one line and is marked done only when a real gateway reply satisfies it.
import type { KeyResult } from "@/lib/console";

type Outcome = Pick<KeyResult, "status" | "ghost" | "reply" | "nextLine">;

interface Mission { id: string; title: string; how: string; line: string; done: string }

export const MISSIONS: readonly Mission[] = [
  { id: "forecast", title: "Get a forecast", how: "Send the line. You get the weather for one ZIP code.", line: "WX:97035", done: "A forecast came back." },
  { id: "recover", title: "Make a mistake, then fix it", how: "This line has a space where a colon belongs. Send it, then press Use on the ghost line and send that.", line: "MSG N4HUR:BRIDGE OUT", done: "You recovered with the ghost line." },
  { id: "radiogram", title: "Send an emergency radiogram", how: "A message marked as an emergency, in the ICS-213 layout.", line: "MSG:N4HUR:SHELTER FULL 40 PPL PRI:EMERGENCY FMT:ICS213", done: "The gateway took an emergency radiogram." },
  { id: "ask", title: "Ask a question", how: "A short answer with its source, from the built-in topics.", line: "HFAsk:FLASH FLOOD", done: "An answer came back with its source." },
];

export interface Progress { done: ReadonlySet<string>; pending: string | null }
export const START: Progress = { done: new Set(), pending: null };

// Progress rebuilt from exchanges already in the session, such as lines keyed on the home page.
export const fold = (list: readonly (Outcome & { line: string })[]): Progress => list.reduce((p, e) => advance(p, e.line, e), START);

// A reply counts only when it came back whole: the link did not lose it and it is not a ghost line.
const whole = (r: Outcome) => r.status === "ok" && !r.ghost && r.reply.length > 0;

// Folds one exchange into the progress. `pending` is the corrected line a ghost named, waiting to be keyed.
export function advance(p: Progress, line: string, r: Outcome): Progress {
  const done = new Set(p.done);
  const l = line.trim();
  let pending = p.pending;
  if (r.status === "ok" && r.ghost) {
    // The gateway's own TX CUT and LINK DROPPED name the same line again; only a corrected line counts as a fix.
    pending = r.nextLine && r.nextLine !== l && !/^ERR:(TX CUT|LINK DROPPED|TOO LONG)\b/.test(r.reply) ? r.nextLine : null;
  } else if (whole(r)) {
    if (/^WX:/.test(l)) done.add("forecast");
    if (/^HFAsk:/.test(l)) done.add("ask");
    if (/^(MSG|EMAIL):/.test(l) && /\bPRI:EMERGENCY\b/.test(l)) done.add("radiogram");
    if (pending && l === pending) done.add("recover");
    pending = null;
  }
  return { done, pending };
}

// The mission to show instructions for: the ghost-line fix when one is waiting, otherwise the first one not done. Null when all are done.
export function activeMission(p: Progress): { mission: Mission; waiting: boolean } | null {
  const recover = MISSIONS.find((m) => m.id === "recover");
  if (recover && p.pending !== null && !p.done.has("recover")) return { mission: recover, waiting: true };
  const next = MISSIONS.find((m) => !p.done.has(m.id));
  return next ? { mission: next, waiting: false } : null;
}
