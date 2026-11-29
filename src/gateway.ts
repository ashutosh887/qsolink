// Turns one operator line into exactly one reply that fits the budget and ends with the callsign.
import { byteLength, budgetFor, fitToBudget, DEFAULT_MODE, type Mode } from "./budget.ts";
import { parse, type Parsed } from "./templates.ts";
import { checkReply, isBusiness, stationCallsign } from "./part97.ts";

// An agent takes a parsed request and returns reply text, or throws / returns null when no source answers.
export type Agent = (req: Parsed, line: string) => Promise<string | null>;

interface GatewayOptions {
  agent: Agent;
  mode?: Mode;
  callsign?: string;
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

// Exactly one reply for any input line (P1), within budget (P2), ending with the callsign (P4).
export async function handle(line: string, opts: GatewayOptions): Promise<string> {
  const mode = opts.mode ?? DEFAULT_MODE;
  const callsign = opts.callsign ?? stationCallsign();
  const parsed = parse(line);
  if (!parsed.ok) return finalize(parsed.ghost, callsign, mode);

  const operatorText = JSON.stringify(parsed);
  if (isBusiness(operatorText)) return finalize("ERR:PART97:NO BUSINESS TRAFFIC", callsign, mode);

  let text: string | null = null;
  try {
    text = await opts.agent(parsed, line);
  } catch {
    text = null;
  }
  if (!text) return finalize(`ERR:NO SOURCE KEY:${clip(line.trim(), 120)}`, callsign, mode);

  const reply = finalize(text, callsign, mode);
  const verdict = checkReply(reply, callsign);
  return verdict.ok ? reply : finalize(verdict.message, callsign, mode);
}
