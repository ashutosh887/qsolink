// FCC Part 97 checks: station callsign, business-traffic detection, and the reply verdict.
const CALLSIGN_ENV = "QSOLINK_CALLSIGN";
const DEFAULT_CALLSIGN = "N0CALL";

export function stationCallsign(env: Record<string, string | undefined> = process.env): string {
  return env[CALLSIGN_ENV] || DEFAULT_CALLSIGN;
}

// Phrases that signal business or employer traffic (47 CFR 97.113(a)(2)-(3)). Two-word phrases allow no space
// because the normaliser below can join letters that were spread out to dodge the match.
const BUSINESS = [
  /\binvoice\b/, /\bpurchase\s*order\b/, /\bquote\s*for\b/, /\bon\s*behalf\s*of\s*(?:my\s*|the\s*)?(?:employer|company|client|boss)\b/,
  /\bmy\s*(?:employer|company|boss)\b/, /\bfor\s*(?:hire|pay|profit)\b/, /\bbuy\s*now\b/, /\bsale\b/, /\bpromo(?:tion)?\b/, /\bpayroll\b/,
];

// Look-alike letters from other scripts that read as Latin letters.
const HOMOGLYPHS: Record<string, string> = {
  "\u0430": "a", "\u0435": "e", "\u043E": "o", "\u0440": "p", "\u0441": "c", "\u0445": "x", "\u0456": "i", "\u0458": "j",
  "\u0455": "s", "\u0443": "y", "\u043A": "k", "\u0501": "d", "\u03BF": "o", "\u03B1": "a", "\u03B5": "e", "\u03B9": "i", "\u03BD": "v",
};
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };

// Fold a text to the plain lowercase letters a reader would see: compatibility forms (NFKC), accents, zero-width and
// format characters, look-alike letters, and letters spread out with dots, dashes or spaces ("i.n.v.o.i.c.e").
function fold(text: string, leet: boolean): string {
  let t = text.normalize("NFKD").replace(/\p{Mn}|\p{Cf}/gu, "").normalize("NFKC").toLowerCase();
  t = t.replace(/[\u0400-\u04FF\u0370-\u03FF]/g, (c) => HOMOGLYPHS[c] ?? c);
  if (leet) {
    // Only inside a token that also has a letter, so plain numbers (ZIPs, times) stay numbers.
    t = t.replace(/[\p{L}\p{N}@$]+/gu, (w) => (/\p{L}/u.test(w) && /[013457@$]/.test(w) ? w.replace(/[013457@$]/g, (c) => LEET[c]) : w));
  }
  const alone = "(?<![\\p{L}\\p{N}])";
  t = t.replace(new RegExp(`${alone}\\p{L}(?:\\s*[.\\-_*|,]\\s*\\p{L}){2,}(?![\\p{L}\\p{N}])`, "gu"), (run) => run.replace(/[^\p{L}]/gu, ""));
  t = t.replace(new RegExp(`${alone}\\p{L}(?:\\s+\\p{L}){3,}(?![\\p{L}\\p{N}])`, "gu"), (run) => run.replace(/\s/g, ""));
  return t;
}

export function isBusiness(text: string): boolean {
  const seen = [fold(text, false), fold(text, true)];
  return seen.some((t) => BUSINESS.some((r) => r.test(t)));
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
