// Turns one operator line into exactly one reply that fits the budget and ends with the callsign.
import { byteLength, budgetFor, fitToBudget, DEFAULT_MODE, type Mode } from "./budget.ts";
import { ghost, parse, splitLang, type Parsed } from "./templates.ts";
import type { Adaption } from "./adaption.ts";
import { checkReply, isBusiness, stationCallsign } from "./part97.ts";

// An agent takes a parsed request and returns reply text, or throws / returns null when no source answers.
export type Agent = (req: Parsed, line: string) => Promise<string | null>;

interface GatewayOptions {
  agent: Agent;
  mode?: Mode;
  callsign?: string;
  // Optional model steps (LANG, squeeze, free-text suggestion). Absent means the model-free path.
  adaption?: Adaption | null;
}

// Model steps must not break the gateway: any throw is the same as no answer.
async function attempt<T>(step: () => Promise<T | null>): Promise<T | null> {
  try {
    return await step();
  } catch {
    return null;
  }
}

// Make a reply that ends with the callsign once and fits the budget. Text is cut with the cut mark if needed.
// An agent that already signed (the Kiro agent must) is not signed twice.
export function finalize(text: string, callsign: string, mode: Mode = DEFAULT_MODE): string {
  const tail = ` ${callsign}`;
  const room = budgetFor(mode) - byteLength(tail);
  let body = text.replace(/\s+/g, " ").trim();
  if (body.endsWith(tail)) body = body.slice(0, -tail.length).trimEnd();
  return fitToBudget(body, mode, room) + tail;
}

function clip(s: string, max: number): string {
  let out = "";
  for (const ch of s) {
    if (byteLength(out + ch) > max) break;
    out += ch;
  }
  return out;
}

const FREE_TEXT_GHOST = /^ERR:((?:NO|UNKNOWN) TEMPLATE) KEY:/;

// Free text that matches no template: offer a line the parser accepts, when the model writes one that passes the checks.
async function suggestGhost(failure: string, line: string, adaption: Adaption, callsign: string, mode: Mode): Promise<string> {
  const reason = failure.match(FREE_TEXT_GHOST)?.[1];
  if (!reason) return failure;
  const room = budgetFor(mode) - byteLength(`${ghost(reason, "WX", "")} ${callsign}`);
  const suggestion = await attempt(() => adaption.suggest(line, room));
  return suggestion ? ghost(reason, "WX", suggestion) : failure;
}

// Text that would be cut is rewritten by the model when the rewrite fits and keeps every number.
async function squeezeIfCut(text: string, adaption: Adaption, callsign: string, mode: Mode): Promise<string> {
  const tail = ` ${callsign}`;
  let body = text.replace(/\s+/g, " ").trim();
  if (body.endsWith(tail)) body = body.slice(0, -tail.length).trimEnd();
  const room = budgetFor(mode) - byteLength(tail);
  if (byteLength(body) <= room) return text;
  return (await attempt(() => adaption.squeeze(body, room))) ?? text;
}

const isAnswer = (reply: string) => !reply.startsWith("ERR:") && !reply.startsWith("NO SOURCE");

// Exactly one reply for any input line (P1), within budget (P2), ending with the callsign (P4).
export async function handle(line: string, opts: GatewayOptions): Promise<string> {
  const mode = opts.mode ?? DEFAULT_MODE;
  const callsign = opts.callsign ?? stationCallsign();
  const adaption = opts.adaption ?? null;
  const split = splitLang(line);
  if (!split.ok) return finalize(split.ghost, callsign, mode);
  const parsed = parse(split.line);
  if (!parsed.ok) {
    const ghostLine = adaption ? await suggestGhost(parsed.ghost, split.line.trim(), adaption, callsign, mode) : parsed.ghost;
    return finalize(ghostLine, callsign, mode);
  }

  const operatorText = JSON.stringify(parsed);
  if (isBusiness(operatorText)) return finalize("ERR:PART97:NO BUSINESS TRAFFIC", callsign, mode);

  let text: string | null = null;
  try {
    text = await opts.agent(parsed, split.line);
  } catch {
    text = null;
  }
  if (!text) return finalize(`ERR:NO SOURCE KEY:${clip(line.trim(), 120)}`, callsign, mode);
  // A data source that answered "NO SOURCE: <reason>" is a failure too, so it gets a ghost line.
  const missing = /^NO SOURCE:?\s*(.*)$/.exec(text.trim());
  if (missing) return finalize(`ERR:NO SOURCE${missing[1] ? ` ${missing[1].toUpperCase()}` : ""} KEY:${clip(line.trim(), 120)}`, callsign, mode);

  const reply = finalize(adaption ? await squeezeIfCut(text, adaption, callsign, mode) : text, callsign, mode);
  const verdict = checkReply(reply, callsign);
  if (!verdict.ok) return finalize(verdict.message, callsign, mode);
  const lang = split.lang;
  if (adaption && lang && isAnswer(reply)) return (await attempt(() => adaption.translate(reply, lang, callsign, budgetFor(mode)))) ?? reply;
  return reply;
}
