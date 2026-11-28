// FCC Part 97 checks: station callsign, business-traffic detection, and the reply verdict.
const CALLSIGN_ENV = "QSOLINK_CALLSIGN";
const DEFAULT_CALLSIGN = "N0CALL";

export function stationCallsign(env: Record<string, string | undefined> = process.env): string {
  return env[CALLSIGN_ENV] || DEFAULT_CALLSIGN;
}

// Phrases that signal business or employer traffic (47 CFR 97.113(a)(2)-(3)).
const BUSINESS = [
  /\binvoice\b/i, /\bpurchase order\b/i, /\bquote for\b/i, /\bon behalf of (?:my |the )?(?:employer|company|client|boss)\b/i,
  /\bmy (?:employer|company|boss)\b/i, /\bfor (?:hire|pay|profit)\b/i, /\bbuy now\b/i, /\bsale\b/i, /\bpromo(?:tion)?\b/i, /\bpayroll\b/i,
];

export function isBusiness(text: string): boolean {
  return BUSINESS.some((r) => r.test(text));
}

export function endsWithCallsign(reply: string, callsign: string): boolean {
  return reply.trimEnd().endsWith(callsign);
}

type Verdict = { ok: true } | { ok: false; message: string };

export function checkReply(reply: string, callsign: string): Verdict {
  if (!endsWithCallsign(reply, callsign)) return { ok: false, message: `ERR:PART97:NO CALLSIGN (reply must end with ${callsign})` };
  if (isBusiness(reply)) return { ok: false, message: "ERR:PART97:NO BUSINESS TRAFFIC" };
  return { ok: true };
}
