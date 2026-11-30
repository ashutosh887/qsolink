// Data and parsing for the radio room: example lines, quips per failure, and validation of the /api/key response.

// Example lines for the demo, grouped by purpose. Every line parses as labelled: the "Mistakes" group fails on purpose and the gateway answers with a ghost line.
export interface Chip { line: string; what: string }
export interface ChipGroup { id: string; label: string; chips: readonly Chip[] }
export const CHIP_GROUPS: readonly ChipGroup[] = [
  { id: "wx", label: "Weather", chips: [
    { line: "WX:97035", what: "Forecast and alerts for Lake Oswego, Oregon" },
    { line: "WX:10001", what: "Forecast and alerts for New York" },
    { line: "WX:33101", what: "Forecast and alerts for Miami" },
  ] },
  { id: "ask", label: "Ask", chips: [
    { line: "HFAsk:EVAC ROUTE ZONE 12", what: "An evacuation answer from the built-in topics, with its source" },
    { line: "HFAsk:WHAT IS A TORNADO WARNING", what: "A shelter answer from the built-in topics, with its source" },
    { line: "HFAsk:FLASH FLOOD", what: "A flood answer from the built-in topics, with its source" },
    { line: "HFAsk:POWER OUTAGE", what: "A power outage answer from the built-in topics, with its source" },
    { line: "HFAsk:HURRICANE", what: "No built-in topic, so the gateway asks Wikipedia and cuts the answer to fit" },
  ] },
  { id: "msg", label: "Message", chips: [
    { line: "MSG:N4HUR:BRIDGE OUT ON ROUTE 9", what: "A message for another station" },
    { line: "MSG:W1AW:ALL SAFE", what: "A short message for another station" },
  ] },
  { id: "email", label: "Email", chips: [
    { line: "EMAIL:ops@example.org:SHELTER:12 BEDS FREE", what: "A short email" },
  ] },
  { id: "radiogram", label: "Radiogram", chips: [
    { line: "MSG:N4HUR:SHELTER FULL 40 PPL PRI:EMERGENCY FMT:ICS213", what: "An emergency message in the ICS-213 layout" },
    { line: "MSG:W1AW:ALL SAFE PRI:WELFARE", what: "A welfare message, so family can hear you are safe" },
    { line: "EMAIL:a@b.org:NEED WATER:50 CASES PRI:PRIORITY FMT:ICS213", what: "A priority email in the ICS-213 layout" },
    { line: "MSG:N4HUR:BRIDGE OUT PRI:URGENT", what: "On purpose: URGENT is not a precedence, so the ghost names the fix" },
  ] },
  { id: "lang", label: "Language", chips: [
    { line: "WX:97035 LANG:TL", what: "Weather, reply asked in Tagalog" },
    { line: "WX:10001 LANG:ES", what: "Weather, reply asked in Spanish" },
    { line: "HFAsk:FLASH FLOOD LANG:ID", what: "A question, reply asked in Bahasa Indonesia" },
    { line: "WX:97035 LANG:VI", what: "Weather, reply asked in Vietnamese" },
  ] },
  { id: "oops", label: "Mistakes to try", chips: [
    { line: "wx:97035", what: "Wrong letter case in the template name" },
    { line: "MSG N4HUR:BRIDGE OUT", what: "A space where a colon belongs" },
    { line: "WX:9703", what: "A ZIP with four digits" },
    { line: "POS:W1", what: "A callsign that fails the check" },
    { line: "PLEASE WX:97035", what: "Words before the template" },
    { line: "WHAT IS THE WEATHER", what: "Free text with no template" },
    { line: "WX:97035 LANG:XX", what: "A language code that does not exist" },
    { line: "HFAsk:WHAT IS A TSUNAMI", what: "A question the gateway has no source for" },
  ] },
  { id: "pos", label: "Position", chips: [
    { line: "POS:W1AW", what: "Last known position of W1AW, from aprs.fi" },
    { line: "POS:N0CALL", what: "A callsign that has probably not beaconed" },
  ] },
];

// The demo link. Mirrors src/budget.ts (hf300 baud, 10 bits per byte); test/console-chips.test.ts checks they agree.
export const LINK_BAUD = 300;
export const LINK_BITS_PER_BYTE = 10;
export const CPS = LINK_BAUD / LINK_BITS_PER_BYTE; // bytes per second on the link, also the log's crawl rate
export const airSeconds = (bytes: number): number => (bytes * LINK_BITS_PER_BYTE) / LINK_BAUD;
export const DEFAULT_BUDGET = 256;
export const GREETING = "The internet is out and the band is open. Start with the weather.";

// One dry line per failure, keyed by the ERR code at the start of the reply.
const QUIPS: ReadonlyArray<readonly [string, string]> = [
  ["NO TEMPLATE", "No template. The gateway reads five kinds of line, and the weather is the easy one."],
  ["UNKNOWN TEMPLATE", "That template does not exist. There are five, and the weather is the easy one."],
  ["CASE", "Capitals matter. The gateway is picky."],
  ["BAD ZIP", "A ZIP is five digits. Not four, not six."],
  ["BAD CALLSIGN", "That callsign would not survive a licence check."],
  ["BAD ADDRESS", "That address goes nowhere, even with the internet up."],
  ["MISSING FIELD", "Something is missing. The colons are not decoration."],
  ["EXTRA WORDS", "Words before the template cost airtime. I trimmed them."],
  ["SPACES", "Spaces are airtime. I took the extras out."],
  ["PUNCTUATION", "A trailing full stop still costs a byte. Gone."],
  ["BAD LANG", "That is not one of the six languages. Pick from the list."],
  ["CONTROL CHARS", "Hidden characters do not belong on the air. Cleaned."],
  ["DUPLICATE", "Once is enough. I kept the first."],
  ["BAD PRI", "That is not a precedence. Four to pick from."],
  ["BAD FMT", "ICS213 is the only layout."],
  ["MODIFIER ONLY", "PRI and FMT belong on MSG and EMAIL."],
  ["TOO LONG", "Too long for the link. Shorten it and key it again."],
  ["TX CUT", "Key the same line again."],
  ["LINK DROPPED", "Key the same line again."],
  ["SEPARATOR", "A colon, not a space. Small ghost, firm opinions."],
  ["NO SOURCE", "I found nothing to answer with. Try a topic from the list."],
  ["PART97:NO BUSINESS TRAFFIC", "Business traffic stays off the air. Part 97 is strict."],
  ["PART97:NO CALLSIGN", "The reply forgot to sign, so I held it back."],
];

export const LINK_QUIPS = {
  "lost-up": "The band ate your line. Again, slower.",
  "cut-up": "A fade cut you off mid-word. Same line, once more.",
  "lost-down": "Your answer faded on the way back. Ask again.",
  again: "Key the same line again.",
  offline: "The gateway did not answer. Same line again.",
  error: "The gateway would not take that line. Try one from the list below.",
  limited: "Too many lines this minute. Wait a minute, then key the same line.",
} as const;

export function quipFor(reply: string): string {
  const body = reply.replace(/^ERR:/, "");
  const hit = QUIPS.find(([code]) => body.startsWith(code));
  return hit ? hit[1] : "That did not work. Try one of the lines below.";
}

// True when the link, not the operator, spoiled the exchange: a lost or cut line or reply, or the gateway's own TX CUT and LINK DROPPED ghost lines.
export const isLinkFailure = (r: { status: string; reply: string }): boolean => r.status !== "ok" || /^ERR:(TX CUT|LINK DROPPED)\b/.test(r.reply);

// One check the gateway ran on the line or its reply, in the order they ran. Older servers send none.
export interface Decision { check: string; decision: "allow" | "block"; reason: string; bytes: number | null; budget: number | null }

// The text of one check row, such as "budget 102/256 ok" or "part97 blocked: NO BUSINESS TRAFFIC".
export function checkText(d: Decision): string {
  const detail = d.bytes !== null && d.budget !== null ? `${d.bytes}/${d.budget}` : d.reason;
  return d.decision === "allow" ? `${d.check} ${detail} ok` : `${d.check} blocked: ${d.reason}`;
}

// The collapsed heading: how many checks passed, or which ones blocked.
export function checksSummary(ds: readonly Decision[]): string {
  const blocked = ds.filter((d) => d.decision === "block");
  return blocked.length ? `Checks: ${blocked.map((d) => d.check).join(", ")} blocked` : `Checks: ${ds.length} of ${ds.length} ok`;
}

function parseDecisions(x: unknown): Decision[] {
  if (!Array.isArray(x)) return [];
  const out: Decision[] = [];
  for (const d of x) {
    if (!isRecord(d) || typeof d.check !== "string" || typeof d.reason !== "string") continue;
    if (d.decision !== "allow" && d.decision !== "block") continue;
    out.push({
      check: d.check, decision: d.decision, reason: d.reason,
      bytes: typeof d.bytes === "number" ? d.bytes : null, budget: typeof d.budget === "number" ? d.budget : null,
    });
  }
  return out;
}

export type LinkStatus = "ok" | "lost-up" | "cut-up" | "lost-down";
interface Leg { ms: number; bytes: number }
export interface KeyResult {
  status: LinkStatus;
  reply: string;
  ghost: boolean;
  nextLine: string | null;
  up: Leg;
  down: Leg;
  budget: number | null;
  callsign: string | null;
  adaption: "used" | "capped" | null;
  decisions: Decision[];
}

// What came back from one POST, before any of it is shown.
export type KeyOutcome =
  | { kind: "result"; result: KeyResult }
  | { kind: "limited"; error: string | null }
  | { kind: "offline" }
  | { kind: "timeout" }
  | { kind: "error"; error: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isLeg = (x: unknown): x is Leg => isRecord(x) && typeof x.ms === "number" && typeof x.bytes === "number";
const STATUSES: readonly string[] = ["ok", "lost-up", "cut-up", "lost-down"];
const isStatus = (x: unknown): x is LinkStatus => typeof x === "string" && STATUSES.includes(x);

function parseResult(x: unknown): KeyResult | null {
  if (!isRecord(x) || !isStatus(x.status) || !isLeg(x.up) || !isLeg(x.down)) return null;
  return {
    status: x.status,
    reply: typeof x.reply === "string" ? x.reply : "",
    ghost: x.ghost === true,
    nextLine: typeof x.nextLine === "string" ? x.nextLine : null,
    up: x.up,
    down: x.down,
    budget: typeof x.budget === "number" ? x.budget : null,
    callsign: typeof x.callsign === "string" ? x.callsign : null,
    adaption: x.adaption === "used" || x.adaption === "capped" ? x.adaption : null,
    decisions: parseDecisions(x.decisions),
  };
}

// A gateway that takes longer than this is treated as not answering, so one hung request cannot lock the room.
export const KEY_TIMEOUT_MS = 15_000;

export async function keyLine(line: string): Promise<KeyOutcome> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), KEY_TIMEOUT_MS);
  try {
    return await readOutcome(await fetch("/api/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ line }),
      signal: ctl.signal,
    }));
  } catch {
    return ctl.signal.aborted ? { kind: "timeout" } : { kind: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

async function readOutcome(res: Response): Promise<KeyOutcome> {
  const body: unknown = await res.json().catch((e: unknown) => { if (e instanceof DOMException && e.name === "AbortError") throw e; return null; });
  const error = isRecord(body) && typeof body.error === "string" ? body.error : null;
  if (res.status === 429) return { kind: "limited", error };
  // A proxy in front of the gateway answers 502 to 504 when the gateway itself is unreachable.
  if (res.status >= 502 && res.status <= 504) return { kind: "offline" };
  if (!res.ok) return { kind: "error", error: error ?? `HTTP ${res.status}` };
  const result = parseResult(body);
  return result ? { kind: "result", result } : { kind: "offline" };
}

// Console commands run in the browser and never reach the gateway.
export type LocalCommand = "help" | "clear" | "history";
export function localCommand(line: string): LocalCommand | null {
  const word = line.trim().toLowerCase();
  return word === "help" || word === "?" ? "help" : word === "clear" ? "clear" : word === "history" ? "history" : null;
}

// Matches the gateway's no-key reply, so the "about" panel states the aprs.fi key only when the server says it is missing.
export const isNoKeyReply = (reply: string): boolean => /^ERR:NO SOURCE\b/.test(reply) && /\bKEY NOT SET\b/.test(reply);

export const LANG_CODES = ["TL", "ID", "MS", "VI", "TH", "ES"] as const;

export const HELP_LINES: readonly string[] = [
  "Five templates. Key one line, get one reply.",
  "WX:<ZIP>",
  "   WX:97035",
  "POS:<CALLSIGN>",
  "   POS:W1AW",
  "HFAsk:<QUESTION>",
  "   HFAsk:FLASH FLOOD",
  "MSG:<CALLSIGN>:<TEXT>",
  "   MSG:N4HUR:BRIDGE OUT ON ROUTE 9",
  "EMAIL:<TO>:<SUBJECT>:<BODY>",
  "   EMAIL:ops@example.org:SHELTER:12 BEDS FREE",
  "Add PRI:<EMERGENCY|PRIORITY|WELFARE|ROUTINE> and FMT:ICS213 at the end of a MSG or EMAIL line to mark it as a radiogram.",
  "   MSG:N4HUR:SHELTER FULL 40 PPL PRI:EMERGENCY FMT:ICS213",
  `Add LANG:<code> after a line to ask for a reply in ${LANG_CODES.join(", ")}.`,
  "   WX:97035 LANG:TL",
  "LANG replies use a model step, capped per visitor and per hour. When the cap is spent the reply stays plain English.",
  "Anything else gets a ghost line that names the line to key next. Tab accepts it.",
  "Commands that stay in the browser: HELP, CLEAR, HISTORY. Up and Down recall earlier lines.",
  "Sound is off until you turn it on. Then each reply plays one Bell 103 burst; choose Full reply to hear all of it.",
];

export function historyLines(sent: readonly string[]): string[] {
  return sent.length ? sent.map((l, i) => `${String(i + 1).padStart(2)}  ${l}`) : ["No lines keyed yet."];
}

// Disaster day: the scripted session on /demo. Each line goes to the real gateway. The last step is a mistake that ends in a ghost line, which the script accepts with Tab.
export const DISASTER_DAY = {
  intro: "Disaster day. Power and cell service are out. These lines go to the live gateway, and each reply is its own.",
  steps: [
    { line: "WX:97035", note: "Ask for the weather.", recover: false },
    { line: "HFAsk:EVAC ROUTE ZONE 12", note: "Ask for the evacuation route.", recover: false },
    { line: "MSG:N4HUR:BRIDGE OUT ON ROUTE 9", note: "Warn a station.", recover: false },
    { line: "POS:W1AW", note: "Find a station.", recover: false },
    { line: "MSG N4HUR:SHELTER OPEN AT HIGH SCHOOL", note: "A tired operator keys a space where a colon belongs.", recover: true },
  ],
  outro: "Done. The last mistake cost one more line, and the ghost named it. Key your own, or run it again.",
} as const;
