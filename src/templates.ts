// Parser for the five operator templates, and the ghost lines that name the next line to key.
export type Template = "WX" | "POS" | "EMAIL" | "MSG" | "HFAsk";

export type Parsed =
  | { ok: true; template: "WX"; zip: string }
  | { ok: true; template: "POS"; callsign: string }
  | ({ ok: true; template: "EMAIL"; to: string; subject: string; body: string } & Radiogram)
  | ({ ok: true; template: "MSG"; callsign: string; text: string } & Radiogram)
  | { ok: true; template: "HFAsk"; question: string };

// Optional handling modifiers on MSG and EMAIL lines. Present only when the operator keyed them.
export type Radiogram = { precedence?: Precedence; format?: Format };

type Failure = { ok: false; ghost: string };

// One valid example per template, used as the KEY when a bad line cannot be repaired.
export const EXAMPLES: Record<Template, string> = {
  WX: "WX:97035",
  POS: "POS:W1AW",
  EMAIL: "EMAIL:a@b.org:SUBJ:BODY",
  MSG: "MSG:W1AW:HELLO",
  HFAsk: "HFAsk:EVAC ROUTE ZONE 12",
};

const CALLSIGN = /^[A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z](?:\/[A-Z0-9]{1,4})?$/;
const ZIP = /^\d{5}$/;
// One @, a local part of letters, digits and ._%+- with no leading, trailing or doubled dot, and a dotted domain of
// letter-digit-hyphen labels ending in a 2+ letter label. No "<", ">", quotes, spaces or control characters can reach SMTP.
const EMAIL_ADDR = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+-]{1,64}(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

function isCallsign(s: string): boolean {
  return CALLSIGN.test(s);
}

export function ghost(reason: string, template: Template, next: string = EXAMPLES[template]): string {
  return `ERR:${reason} KEY:${next}`;
}

const NAMES: Template[] = ["WX", "POS", "EMAIL", "MSG", "HFAsk"];

function parseStrict(line: string): Parsed | Failure {
  const raw = line.trim();
  const i = raw.indexOf(":");
  if (i < 0) return { ok: false, ghost: ghost("NO TEMPLATE", "WX") };
  const head = raw.slice(0, i);
  const rest = raw.slice(i + 1);
  const template = NAMES.find((n) => n === head);
  if (!template) {
    const near = NAMES.find((n) => n.toLowerCase() === head.toLowerCase());
    return { ok: false, ghost: ghost(near ? "CASE" : "UNKNOWN TEMPLATE", near ?? "WX") };
  }
  switch (template) {
    case "WX":
      return ZIP.test(rest) ? { ok: true, template, zip: rest } : { ok: false, ghost: ghost("BAD ZIP", "WX") };
    case "POS":
      return isCallsign(rest)
        ? { ok: true, template, callsign: rest }
        : { ok: false, ghost: ghost("BAD CALLSIGN", "POS") };
    case "EMAIL": {
      const [to, subject, ...body] = rest.split(":");
      if (!to || to.length > 254 || !EMAIL_ADDR.test(to)) return { ok: false, ghost: ghost("BAD ADDRESS", "EMAIL") };
      if (!subject || body.join(":").length === 0) return { ok: false, ghost: ghost("MISSING FIELD", "EMAIL") };
      return { ok: true, template, to, subject, body: body.join(":") };
    }
    case "MSG": {
      const j = rest.indexOf(":");
      const callsign = j < 0 ? rest : rest.slice(0, j);
      const text = j < 0 ? "" : rest.slice(j + 1);
      if (!isCallsign(callsign)) return { ok: false, ghost: ghost("BAD CALLSIGN", "MSG") };
      if (!text) return { ok: false, ghost: ghost("MISSING FIELD", "MSG") };
      return { ok: true, template, callsign, text };
    }
    case "HFAsk":
      return rest.trim() ? { ok: true, template, question: rest.trim() } : { ok: false, ghost: ghost("MISSING FIELD", "HFAsk") };
  }
}

// A suggested line is only offered when it is short enough to fit a ghost reply on the slowest band.
const MAX_REPAIR_BYTES = 160;

// Keying slips that can be fixed without guessing at content: letter case of the template name,
// callsign or ZIP, a space or semicolon where a colon belongs, extra spaces, trailing punctuation, or words
// keyed before the template name. Each template's own fields are rebuilt and the result must parse strictly.
const TRAIL = /[\s.;,!:]+$/;
const FIELD_SEP = /^\s*[:;]\s*|^\s+/;

type Fix = { reason: string; line: string };

function repairBody(name: Template, rest: string): { line: string; sep: boolean; case_: boolean; spaces: boolean; punct: boolean } | null {
  const tidy = (v: string) => v.replace(/\s+/g, "");
  let line: string;
  let sep = false;
  let case_ = false;
  let spaces = false;
  let punct = false;
  switch (name) {
    case "WX":
    case "POS": {
      const bare = rest.replace(TRAIL, "");
      punct = bare !== rest.trim();
      const v = tidy(bare);
      spaces = v !== bare.trim();
      const val = name === "POS" ? v.toUpperCase() : v;
      case_ = val !== v;
      line = `${name}:${val}`;
      break;
    }
    case "MSG": {
      const m = rest.trim().match(/^(\S+?)\s*([:;]|\s)\s*([\s\S]*)$/);
      if (!m) return null;
      const call = m[1].replace(/[:;]+$/, "").toUpperCase();
      sep = m[2] !== ":";
      case_ = call !== m[1];
      line = `MSG:${call}:${m[3].trim()}`;
      spaces = m[3] !== m[3].trim();
      break;
    }
    case "EMAIL": {
      const m = rest.trim().match(/^([^\s:;]+)\s*([:;])\s*([^:;]+?)\s*([:;])\s*([\s\S]+)$/);
      if (!m) return null;
      line = `EMAIL:${m[1]}:${m[3]}:${m[5]}`;
      sep = m[2] !== ":" || m[4] !== ":";
      spaces = rest.trim() !== m[1] + m[2] + m[3] + m[4] + m[5];
      break;
    }
    case "HFAsk":
      line = `HFAsk:${rest.trim()}`;
      spaces = rest !== rest.trim();
      break;
  }
  return { line, sep, case_, spaces, punct };
}

function repairs(raw: string): Fix[] {
  const out: Fix[] = [];
  const re = new RegExp(`(^|\\s)(${NAMES.join("|")})(?:\\s*([:;])\\s*|\\s+)([\\s\\S]*)$`, "i");
  const m = raw.match(re);
  if (m) {
    const name = NAMES.find((n) => n.toLowerCase() === m[2].toLowerCase())!;
    const body = repairBody(name, m[4]);
    if (body) {
      const sepNotColon = m[3] !== ":" || body.sep;
      const spacedColon = /\s[:;]|[:;]\s/.test(raw.slice(m.index! + m[1].length + name.length, m.index! + raw.length - m[4].length));
      const reason = m.index! > 0 || m[1] ? "EXTRA WORDS" : sepNotColon ? "SEPARATOR" : m[2] !== name || body.case_ ? "CASE" : body.spaces || spacedColon ? "SPACES" : body.punct ? "PUNCTUATION" : "";
      if (reason) out.push({ reason, line: body.line });
    }
    return out;
  }
  // No template name: a bare ZIP is a WX request, a bare callsign is the closest skeleton, POS.
  const bare = raw.replace(TRAIL, "").trim();
  if (ZIP.test(bare)) out.push({ reason: "NO TEMPLATE", line: `WX:${bare}` });
  else if (isCallsign(bare.toUpperCase())) out.push({ reason: "NO TEMPLATE", line: `POS:${bare.toUpperCase()}` });
  return out;
}

// Parse one line, without the handling modifiers. A failure carries one ghost line whose KEY is a line
// that parses: the operator's own line repaired when the slip is mechanical, otherwise the template's example.
function parseBase(line: string): Parsed | Failure {
  const strict = parseStrict(line);
  if (strict.ok) return strict;
  for (const fix of repairs(line.trim())) {
    if (new TextEncoder().encode(fix.line).length > MAX_REPAIR_BYTES) continue;
    if (parseStrict(fix.line).ok) return { ok: false, ghost: ghost(fix.reason, "WX", fix.line) };
  }
  return strict;
}

// Reply languages an operator can ask for with a ` LANG:<code>` suffix. One table; the codes are ISO 639-1.
export const LANGS = {
  TL: "Tagalog",
  ID: "Bahasa Indonesia",
  MS: "Bahasa Melayu",
  VI: "Vietnamese",
  TH: "Thai",
  ES: "Spanish",
} as const;
export type Lang = keyof typeof LANGS;

export function isLang(code: string): code is Lang {
  return Object.hasOwn(LANGS, code);
}

type LangSplit = { ok: true; line: string; lang: Lang | null } | Failure;

// Split a trailing ` LANG:<code>` off an operator line. The rest is parsed as usual, so the five
// templates keep their exact grammar. A bad code gets a ghost whose KEY is the line without it, or the
// line with the code corrected when only its letter case was wrong. When the rest does not parse, the
// suffix is dropped and the template's own ghost comes first.
export function splitLang(line: string): LangSplit {
  const m = line.trim().match(/^(.*\S)\s+LANG:(\S*)$/i);
  if (!m) return { ok: true, line, lang: null };
  const [, rest, code] = m;
  const exactLabel = /\sLANG:\S*$/.test(line.trim());
  if (exactLabel && isLang(code)) return { ok: true, line: rest, lang: code };
  if (!parseStrict(rest).ok) return { ok: true, line: rest, lang: null };
  const fixed = code.toUpperCase();
  if (isLang(fixed)) return { ok: false, ghost: ghost("CASE", "WX", `${rest} LANG:${fixed}`) };
  return { ok: false, ghost: ghost(`BAD LANG ${Object.keys(LANGS).join(" ")}`, "WX", rest) };
}

// ARRL radiogram precedences, in order of handling (ARRL Operating Manual, "Precedences and Handling
// Instructions"). Spelled out in full, as the ARRL asks for CW and digital modes.
export const PRECEDENCES = ["EMERGENCY", "PRIORITY", "WELFARE", "ROUTINE"] as const;
export type Precedence = (typeof PRECEDENCES)[number];
// Layouts for a MSG or EMAIL line. ICS213 is the ICS-213 General Message fields in one compact line.
export const FORMATS = ["ICS213"] as const;
export type Format = (typeof FORMATS)[number];

const MODIFIER = /^(.*\S)\s+(PRI|FMT):(\S*)$/i;
const MODIFIER_VALUES: Record<"PRI" | "FMT", readonly string[]> = { PRI: PRECEDENCES, FMT: FORMATS };
const MODIFIER_TEMPLATES: Template[] = ["MSG", "EMAIL"];

// Strip trailing ` PRI:<x>` and ` FMT:<x>` tokens, in the order keyed.
function splitModifiers(line: string): { base: string; mods: { label: string; value: string }[] } {
  let base = line.trim();
  const mods: { label: string; value: string }[] = [];
  for (let m = base.match(MODIFIER); m; m = base.match(MODIFIER)) {
    mods.unshift({ label: m[2], value: m[3] });
    base = m[1];
  }
  return { base, mods };
}

const CONTROLS = /[\u0000-\u001F\u007F-\u009F]/;
const CONTROLS_G = new RegExp(CONTROLS.source, "g");
const byteCount = (s: string) => new TextEncoder().encode(s).length;

// Parse one line. Trailing ` PRI:<precedence>` and ` FMT:ICS213` tokens are allowed on MSG and EMAIL
// only; the rest keeps the template's exact grammar. A bad token gets one ghost whose KEY is the line
// with the tokens corrected or dropped, so the KEY always parses.
export function parse(line: string): Parsed | Failure {
  // Control characters (NUL, escape, tab inside a field, C1) are never part of a field. The KEY is the line without them when that parses.
  if (CONTROLS.test(line.trim())) {
    const clean = line.trim().replace(CONTROLS_G, "");
    const again = parse(clean);
    return { ok: false, ghost: ghost("CONTROL CHARS", "WX", again.ok && byteCount(clean.trim()) <= MAX_REPAIR_BYTES ? clean.trim() : EXAMPLES.WX) };
  }
  const { base, mods } = splitModifiers(line);
  if (mods.length === 0) return parseBase(line);
  const inner = parseBase(base);
  const good: Radiogram = {};
  const kept: string[] = [];
  let reason = "";
  for (const { label, value } of mods) {
    const name = label.toUpperCase() as "PRI" | "FMT";
    const fixed = value.toUpperCase();
    const field = name === "PRI" ? "precedence" : "format";
    if (field in good) {
      reason ||= `DUPLICATE ${name}`;
    } else if (MODIFIER_VALUES[name].includes(fixed)) {
      (good as Record<string, string>)[field] = fixed;
      kept.push(`${name}:${fixed}`);
      if (label !== name || value !== fixed) reason ||= "CASE";
    } else {
      reason ||= `BAD ${name} ${MODIFIER_VALUES[name].join(" ")}`;
    }
  }
  // The base line failed: its own ghost comes first. A mechanical repair keeps the modifiers that were valid.
  if (!inner.ok) {
    const key = inner.ghost.slice(inner.ghost.indexOf(" KEY:") + 5);
    const repaired = parseStrict(key);
    const suffix = kept.length ? ` ${kept.join(" ")}` : "";
    if (repaired.ok && MODIFIER_TEMPLATES.includes(repaired.template) && key !== EXAMPLES[repaired.template] && byteCount(key + suffix) <= MAX_REPAIR_BYTES) {
      return { ok: false, ghost: inner.ghost.slice(0, inner.ghost.indexOf(" KEY:") + 5) + key + suffix };
    }
    return inner;
  }
  if (!MODIFIER_TEMPLATES.includes(inner.template)) return { ok: false, ghost: ghost("MODIFIER ONLY MSG EMAIL", "WX", base) };
  if (reason) {
    const key = `${base}${kept.length ? ` ${kept.join(" ")}` : ""}`;
    return { ok: false, ghost: ghost(reason, "WX", byteCount(key) <= MAX_REPAIR_BYTES ? key : EXAMPLES[inner.template]) };
  }
  return { ...inner, ...good };
}

// One compact line for the recipient. ICS213 carries the General Message fields (to, from, date/time,
// subject, message) with the radiogram number and precedence; PRI alone prefixes the precedence.
export function renderRadiogram(r: Radiogram & { to: string; from: string; text: string; subject?: string; nr?: number; at?: Date }): string {
  if (r.format !== "ICS213") return r.precedence ? `${r.precedence} ${r.text}` : r.text;
  const dt = r.at
    ? `${String(r.at.getUTCDate()).padStart(2, "0")}${String(r.at.getUTCHours()).padStart(2, "0")}${String(r.at.getUTCMinutes()).padStart(2, "0")}Z`
    : "";
  return [
    "ICS213",
    r.nr === undefined ? "" : `NR${r.nr}`,
    r.precedence ?? "ROUTINE",
    `TO:${r.to}`,
    `FM:${r.from}`,
    dt && `DT:${dt}`,
    r.subject && `SUBJ:${r.subject}`,
    `MSG:${r.text}`,
  ].filter(Boolean).join(" ");
}

// The tail a receipt carries so the operator sees what was recorded, for example ` ICS213 NR3 EMERGENCY`.
export function radiogramTag(r: Radiogram & { nr?: number }): string {
  if (!r.format && !r.precedence) return "";
  return [r.format, r.nr === undefined ? "" : `NR${r.nr}`, r.precedence ?? "ROUTINE"].filter(Boolean).map((x) => ` ${x}`).join("");
}
