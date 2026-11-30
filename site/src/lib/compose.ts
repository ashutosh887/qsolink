// The line builder behind the radio room: five templates with labelled fields, and the ghost-line hint for the next line to key.

export type TemplateId = "WX" | "POS" | "HFAsk" | "MSG" | "EMAIL";
interface Field { id: string; label: string; hint: string; placeholder: string; inputMode?: "numeric" | "email" | "text"; max: number; keepCase?: boolean }
export interface Template { id: TemplateId; name: string; what: string; fields: readonly Field[]; radiogram?: boolean }

export const TEMPLATES: readonly Template[] = [
  { id: "WX", name: "Weather", what: "Forecast and alerts for a ZIP code", fields: [
    { id: "zip", label: "ZIP code", hint: "Five digits", placeholder: "97035", inputMode: "numeric", max: 5 },
  ] },
  { id: "HFAsk", name: "Ask", what: "A short answer with its source", fields: [
    { id: "q", label: "Question", hint: "A few words, such as FLASH FLOOD", placeholder: "FLASH FLOOD", max: 120 },
  ] },
  { id: "MSG", name: "Message", what: "A message left for another station", radiogram: true, fields: [
    { id: "to", label: "To callsign", hint: "The station who should read it", placeholder: "N4HUR", max: 10 },
    { id: "text", label: "Message", hint: "Keep it short", placeholder: "BRIDGE OUT ON ROUTE 9", max: 160 },
  ] },
  { id: "EMAIL", name: "Email", what: "A short email", radiogram: true, fields: [
    { id: "to", label: "To address", hint: "An email address", placeholder: "ops@example.org", inputMode: "email", max: 80, keepCase: true },
    { id: "subj", label: "Subject", hint: "A few words", placeholder: "SHELTER", max: 60 },
    { id: "body", label: "Body", hint: "Keep it short", placeholder: "12 BEDS FREE", max: 140 },
  ] },
  { id: "POS", name: "Position", what: "Where a station was last heard, from aprs.fi", fields: [
    { id: "call", label: "Callsign", hint: "For example W1AW", placeholder: "W1AW", max: 10 },
  ] },
];

export const PRIORITIES = ["EMERGENCY", "PRIORITY", "WELFARE", "ROUTINE"] as const;
export type Values = Record<string, string>;
export interface Extras { pri: string; ics: boolean; lang?: string }

// A colon would end the field early, so it becomes a space. Text goes to capitals, the way operators key it.
export function clean(f: Field, raw: string): string {
  const v = raw.replace(/:/g, " ").replace(/\s+/g, " ").trim();
  return f.keepCase ? v : v.toUpperCase();
}

// The built line, with the missing fields named in order. Empty when every field is filled.
export function buildLine(t: Template, values: Values, extras: Extras): { line: string; missing: string[] } {
  const parts = t.fields.map((f) => clean(f, values[f.id] ?? ""));
  const missing = t.fields.filter((_, i) => !parts[i]).map((f) => f.label);
  let line = [t.id, ...parts].join(":");
  if (t.radiogram && extras.pri) line += ` PRI:${extras.pri}`;
  if (t.radiogram && extras.ics) line += " FMT:ICS213";
  if (extras.lang) line += ` LANG:${extras.lang}`;
  return { line, missing };
}

// The ghost bar's hint comes from the reply's own KEY: line, the corrected line the gateway names. A reply with no KEY: line names nothing, so no line is offered.
// A source that needs a key the demo lacks (ERR:NO SOURCE ... KEY NOT SET) points to a source that works.
const DEMO_FALLBACK = "HFAsk:FLASH FLOOD";
export function ghostHint(reply: string, nextLine: string | null): { line: string | null; quip: string | null } {
  // The gateway's KEY: repeats the oversize line, so it cannot be keyed.
  if (/^ERR:TOO LONG\b/.test(reply)) return { line: null, quip: "Shorten the line and key it again." };
  if (/^ERR:NO SOURCE\b/.test(reply) && /\bKEY NOT SET\b/.test(reply)) {
    return { line: DEMO_FALLBACK, quip: "This gateway has no aprs.fi key, so POS cannot answer. Key this working line instead." };
  }
  const at = reply.indexOf(" KEY:");
  if (at < 0) return { line: null, quip: null };
  const rest = reply.slice(at + 5).trim();
  // The server strips the station's callsign from the end; accept its answer only when it is that same line.
  const line = nextLine && rest.startsWith(nextLine) ? nextLine : rest.replace(/ [A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z]$/, "");
  return { line: line || null, quip: null };
}
