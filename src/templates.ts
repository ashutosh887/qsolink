// Parser for the five operator templates, and the ghost lines that name the next line to key.
export type Template = "WX" | "POS" | "EMAIL" | "MSG" | "HFAsk";

export type Parsed =
  | { ok: true; template: "WX"; zip: string }
  | { ok: true; template: "POS"; callsign: string }
  | { ok: true; template: "EMAIL"; to: string; subject: string; body: string }
  | { ok: true; template: "MSG"; callsign: string; text: string }
  | { ok: true; template: "HFAsk"; question: string };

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
const EMAIL_ADDR = /^[^\s:@]+@[^\s:@]+\.[^\s:@]+$/;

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
      if (!to || !EMAIL_ADDR.test(to)) return { ok: false, ghost: ghost("BAD ADDRESS", "EMAIL") };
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

// Common keying slips that can be fixed without guessing at content: wrong letter case in the
// template name, a space instead of the first colon, or words keyed before the template name.
function repairs(raw: string): { reason: string; line: string }[] {
  const out: { reason: string; line: string }[] = [];
  for (const name of NAMES) {
    const m = raw.match(new RegExp(`(^|\\s)(${name})([:\\s])\\s*(.*)$`, "i"));
    if (!m) continue;
    const reason = m.index! > 0 || m[1] ? "EXTRA WORDS" : m[3] !== ":" ? "SEPARATOR" : m[2] !== name ? "CASE" : "";
    if (reason) out.push({ reason, line: `${name}:${m[4].trim()}` });
  }
  return out;
}

// Parse one line. A failure carries one ghost line whose KEY is a line that parses: the operator's
// own line repaired when the slip is mechanical, otherwise the template's example.
export function parse(line: string): Parsed | Failure {
  const strict = parseStrict(line);
  if (strict.ok) return strict;
  for (const fix of repairs(line.trim())) {
    if (new TextEncoder().encode(fix.line).length > MAX_REPAIR_BYTES) continue;
    if (parseStrict(fix.line).ok) return { ok: false, ghost: ghost(fix.reason, "WX", fix.line) };
  }
  return strict;
}
