// Turns one operator line into exactly one reply that fits the budget and ends with the callsign.
import { byteLength, budgetFor, fitToBudget, clipBytes, modeFromEnv, type Mode } from "./budget.ts";
import { ghost, parse, splitLang, EXAMPLES, type Parsed, type Template } from "./templates.ts";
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
// NUL and the other C0/C1 control characters never go on air; tab, newline and the like are whitespace and collapse to a space.
const CONTROLS = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/g;
const stripControls = (s: string) => s.replace(CONTROLS, "");

export function finalize(text: string, callsign: string, mode: Mode = modeFromEnv()): string {
  const tail = ` ${callsign}`;
  const room = budgetFor(mode) - byteLength(tail);
  let body = stripControls(text).replace(/\s+/g, " ").trim();
  if (body.endsWith(tail)) body = body.slice(0, -tail.length).trimEnd();
  return fitToBudget(body, mode, room) + tail;
}

// A shorter line the operator can key: the same template, recipient and modifiers, with the free text cut at a word boundary.
// No ellipsis is added, so the KEY is a plain valid line and is visibly shorter than the one sent. WX and POS have fixed shapes and
// never reach here over length. Returns null when no text remains within `room` bytes.
function shortenLine(parsed: Parsed, lang: string | undefined, room: number): string | null {
  const suffix = (parsed.template === "MSG" || parsed.template === "EMAIL"
    ? `${parsed.precedence ? ` PRI:${parsed.precedence}` : ""}${parsed.format ? ` FMT:${parsed.format}` : ""}` : "") + (lang ? ` LANG:${lang}` : "");
  let head: string;
  let text: string;
  if (parsed.template === "MSG") { head = `MSG:${parsed.callsign}:`; text = parsed.text; }
  else if (parsed.template === "EMAIL") { head = `EMAIL:${parsed.to}:${parsed.subject}:`; text = parsed.body; }
  else if (parsed.template === "HFAsk") { head = "HFAsk:"; text = parsed.question; }
  else return null;
  const avail = room - byteLength(head) - byteLength(suffix);
  if (avail < 1) return null;
  text = text.replace(/\s+/g, " ").trim();
  let cut = clipBytes(text, avail);
  if (byteLength(cut) < byteLength(text)) {
    const at = cut.lastIndexOf(" ");
    // Cut on a word boundary unless the text is a single word longer than the room.
    if (at > 0 && text[cut.length] !== " ") cut = cut.slice(0, at);
  }
  cut = cut.trimEnd();
  if (!cut) return null;
  const key = `${head}${cut}${suffix}`;
  const back = splitLang(key);
  return back.ok && parse(back.line).ok ? key : null;
}

// The ghost line for a source that could not answer. The KEY is the operator's whole line when the ghost fits the budget.
// A line too long for that gets ERR:TOO LONG and a shorter valid line (see shortenLine). When nothing sensible remains,
// or the cut line does not parse, the KEY is the template's example.
function sourceGhost(head: string, line: string, template: Template, callsign: string, mode: Mode, parsed?: Parsed, lang?: string): string {
  const room = (prefix: string) => budgetFor(mode) - byteLength(`${prefix} KEY: ${callsign}`);
  if (byteLength(line) <= room(head)) return `${head} KEY:${line}`;
  const key = parsed ? shortenLine(parsed, lang, room("ERR:TOO LONG")) : null;
  return `ERR:TOO LONG KEY:${key ?? EXAMPLES[template]}`;
}

// The ghost for a line the link lost (TX CUT, LINK DROPPED). A line that fits is repeated as sent; a longer one gets the
// TOO LONG ghost with a shorter KEY, signed and within budget. Returns null when the plain ghost already fits.
export function longLineGhost(line: string, callsign: string, mode: Mode = modeFromEnv()): string | null {
  const split = splitLang(line);
  const parsed = split.ok ? parse(split.line) : null;
  const tooLong = `ERR:TX CUT KEY:${line} ${callsign}`;
  if (byteLength(tooLong) <= budgetFor(mode)) return null;
  const g = sourceGhost("ERR:TX CUT", line.trim(), (parsed?.ok ? parsed.template : "WX"), callsign, mode, parsed?.ok ? parsed : undefined, split.ok ? split.lang : undefined);
  return finalize(g, callsign, mode);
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

// Only an answer is translated. A receipt (QUEUED, STORED, SENT), a ghost line and a NO SOURCE reply carry tokens the operator and
// the Crew poller read as written.
const isAnswer = (reply: string) => !/^(?:ERR:|NO SOURCE|QUEUED\b|STORED\b|SENT\b)/.test(reply);

export type CheckName = "template" | "budget" | "part97";
// One check the gateway ran on a line or its reply; bytes and budget are set on the budget check only.
export interface Decision { check: CheckName; decision: "allow" | "block"; reason: string; bytes?: number; budget?: number }
// A data source that could not answer. permanent is true when keying the same line again cannot help (a key or setting is missing).
export interface NoSource { reason: string; permanent: boolean }
// translated is set only when the line carried a LANG suffix: true when the model step translated the reply, false when it
// was left in English (no model step, a receipt or ghost line, a failed or capped step). The site reads it to explain truthfully.
export interface Handled { reply: string; decisions: Decision[]; noSource?: NoSource; translated?: boolean }

// The budget decision for an outgoing reply: allow only when its bytes fit the mode's budget.
export function budgetDecision(reply: string, mode: Mode = modeFromEnv()): Decision {
  const bytes = byteLength(reply);
  const budget = budgetFor(mode);
  return bytes <= budget
    ? { check: "budget", decision: "allow", reason: `${bytes}/${budget} bytes`, bytes, budget }
    : { check: "budget", decision: "block", reason: `${bytes}/${budget} bytes, over budget`, bytes, budget };
}

// The Part 97 decision for an outgoing reply, from the same checkReply the hook runs.
export function part97Decision(reply: string, callsign: string): Decision {
  const verdict = checkReply(reply, callsign);
  return verdict.ok
    ? { check: "part97", decision: "allow", reason: `signed ${callsign}` }
    : { check: "part97", decision: "block", reason: verdict.message.replace(/^ERR:PART97:/, "") };
}

const templateAllow = (what: string): Decision => ({ check: "template", decision: "allow", reason: `parsed ${what}` });
const templateBlock = (ghostLine: string): Decision => ({
  check: "template", decision: "block", reason: (/^ERR:(.*?) KEY:/.exec(ghostLine)?.[1] ?? "BAD LINE").toLowerCase(),
});

// Exactly one reply for any input line (P1), within budget (P2), ending with the callsign (P4).
export async function handle(line: string, opts: GatewayOptions): Promise<string> {
  return (await handleDetailed(line, opts)).reply;
}

// The same reply plus the ordered checks (template, budget, part97) that decided it.
export async function handleDetailed(line: string, opts: GatewayOptions): Promise<Handled> {
  const mode = opts.mode ?? modeFromEnv();
  const callsign = opts.callsign?.trim() || stationCallsign(); // an empty callsign would sign nothing
  const adaption = opts.adaption ?? null;
  // Checks on the outgoing reply run once, on the final text. A Part 97 block found earlier is passed in.
  const done = (reply: string, template: Decision, part97?: Decision): Handled =>
    ({ reply, decisions: [template, budgetDecision(reply, mode), part97 ?? part97Decision(reply, callsign)], ...(split.ok && split.lang ? { translated: false } : {}) });
  const split = splitLang(line);
  if (!split.ok) return done(finalize(split.ghost, callsign, mode), templateBlock(split.ghost));
  const parsed = parse(split.line);
  if (!parsed.ok) {
    const ghostLine = adaption ? await suggestGhost(parsed.ghost, split.line.trim(), adaption, callsign, mode) : parsed.ghost;
    return done(finalize(ghostLine, callsign, mode), templateBlock(parsed.ghost));
  }
  const parsedOk = templateAllow(parsed.template);

  const operatorText = JSON.stringify(parsed);
  if (isBusiness(operatorText)) {
    return done(finalize("ERR:PART97:NO BUSINESS TRAFFIC", callsign, mode), parsedOk,
      { check: "part97", decision: "block", reason: "NO BUSINESS TRAFFIC" });
  }

  let text: string | null = null;
  try {
    const got: unknown = await opts.agent(parsed, split.line);
    text = typeof got === "string" ? got : null; // an agent that returns anything but text gave no answer
  } catch {
    text = null;
  }
  if (!text || !stripControls(text).trim()) return done(finalize(sourceGhost("ERR:NO SOURCE", line.trim(), parsed.template, callsign, mode, parsed, split.lang), callsign, mode), parsedOk);
  // A data source that answered "NO SOURCE: <reason>" is a failure too, so it gets a ghost line.
  const missing = /^NO SOURCE:?\s*(.*)$/.exec(text.trim());
  if (missing) {
    const reason = stripControls(missing[1]).toUpperCase();
    const out = done(finalize(sourceGhost(`ERR:NO SOURCE${reason ? ` ${reason}` : ""}`, line.trim(), parsed.template, callsign, mode, parsed, split.lang), callsign, mode), parsedOk);
    return { ...out, noSource: { reason, permanent: /\bNOT SET\b/.test(reason) } };
  }

  const reply = finalize(adaption ? await squeezeIfCut(text, adaption, callsign, mode) : text, callsign, mode);
  const verdict = part97Decision(reply, callsign);
  if (verdict.decision === "block") return done(finalize(`ERR:PART97:${verdict.reason}`, callsign, mode), parsedOk, verdict);
  const lang = split.lang;
  if (adaption && lang && parsed.template !== "MSG" && parsed.template !== "EMAIL" && isAnswer(reply)) {
    const out = await attempt(() => adaption.translate(reply, lang, callsign, budgetFor(mode)));
    return { ...done(out ?? reply, parsedOk), translated: out !== null };
  }
  return done(reply, parsedOk);
}
