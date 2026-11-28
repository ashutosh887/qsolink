// Parser for the five operator templates, and the ghost lines that name the next line to key.
export type Template = "WX" | "POS" | "EMAIL" | "MSG" | "HFAsk";

export type Parsed =
  | { ok: true; template: "WX"; zip: string }
  | { ok: true; template: "POS"; callsign: string }
  | { ok: true; template: "EMAIL"; to: string; subject: string; body: string }
  | { ok: true; template: "MSG"; callsign: string; text: string }
  | { ok: true; template: "HFAsk"; question: string };

type Failure = { ok: false; ghost: string };

// One valid example per template. A ghost line always ends with one of these.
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

export function ghost(reason: string, template: Template): string {
  return `ERR:${reason} KEY:${EXAMPLES[template]}`;
}

const NAMES: Template[] = ["WX", "POS", "EMAIL", "MSG", "HFAsk"];

export function parse(line: string): Parsed | Failure {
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
