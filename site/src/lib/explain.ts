// Plain-English meaning of one exchange, derived from the reply text, the link status and the gateway's decisions.
import type { Exchange } from "@/lib/session";

type MeaningTone = "ok" | "ghost" | "lost";
export interface Meaning { tone: MeaningTone; title: string; body: string }

// Keyed by the text after ERR:. The first prefix that matches wins.
const ERRORS: ReadonlyArray<readonly [string, string, string]> = [
  ["PART97:NO BUSINESS TRAFFIC", "The gateway refused this.", "Business traffic is not allowed on amateur radio (FCC Part 97). The reply has no line to key next, because no corrected version of a business message would be legal."],
  ["PART97:NO CALLSIGN", "The gateway held the reply back.", "Every reply must end with the station callsign, and this one did not."],
  ["NO TEMPLATE", "The gateway did not know what you asked.", "The line did not start with one of the five templates, and the gateway does not guess. The line after KEY: is a working one to send instead."],
  ["UNKNOWN TEMPLATE", "That template does not exist.", "There are five: WX, POS, HFAsk, MSG and EMAIL. The line after KEY: is a working one."],
  ["CASE", "Capital letters matter.", "Template names are case sensitive, so wx is not WX. The line after KEY: has the right case."],
  ["BAD ZIP", "That is not a ZIP code.", "WX needs a US ZIP of exactly five digits."],
  ["BAD CALLSIGN", "That callsign did not pass the format check.", "A callsign has a prefix, a digit and a suffix, such as W1AW."],
  ["BAD ADDRESS", "That email address would not deliver.", "EMAIL needs an address with a name, an @ and a domain."],
  ["MISSING FIELD", "A part of the line is missing.", "Each template has fixed fields separated by colons. The line after KEY: shows the shape."],
  ["EXTRA WORDS", "There were extra words before the template.", "Every character costs airtime at 300 baud, so the gateway dropped them and named the clean line."],
  ["SEPARATOR", "A colon belongs there, not a space.", "Fields are separated by colons. The line after KEY: is your own line with the colon fixed."],
  ["BAD PRI", "That is not a precedence.", "PRI takes EMERGENCY, PRIORITY, WELFARE or ROUTINE."],
  ["MODIFIER ONLY", "That modifier does not work on this template.", "PRI and FMT only apply to MSG and EMAIL lines."],
  ["SPACES", "Extra spaces crept in.", "Spaces around a colon or doubled inside a field cost airtime. The line after KEY: is your own line with them removed."],
  ["PUNCTUATION", "There was stray punctuation at the end.", "A trailing full stop or comma is one more byte on a slow link. The line after KEY: is your own line without it."],
  ["BAD LANG", "That language code does not exist.", "LANG takes TL, ID, MS, VI, TH or ES. The line after KEY: is the line without it."],
  ["CONTROL CHARS", "The line had hidden control characters.", "They can corrupt a message on the link, so the gateway dropped them and named a clean line."],
  ["DUPLICATE", "A modifier appeared twice.", "Each of PRI and FMT goes on a line once. The line after KEY: keeps the first."],
  ["BAD FMT", "That is not a message layout.", "FMT takes ICS213."],
  ["TOO LONG", "That line is too long.", "Shorten the line and key it again."],
  ["TX CUT", "The reply was cut off on the link.", "A fade broke the reply mid-send. Key the same line again."],
  ["LINK DROPPED", "The reply was lost on the link.", "The band dropped it. Key the same line again."],
];

const bytesNote = (ex: Exchange): string => {
  const d = ex.decisions.find((x) => x.check === "budget" && x.bytes !== null && x.budget !== null);
  const n = d?.bytes ?? ex.bytes;
  const cap = d?.budget ?? ex.budget;
  return n > 0 ? ` The reply used ${n} of ${cap} bytes and ends with ${ex.callsign ?? "the station callsign"}.` : "";
};

// What happened to a LANG: request: translated by a model step, or left in English.
const langNote = (ex: Exchange): string => {
  if (!/\sLANG:\w+/.test(ex.line)) return "";
  if (ex.adaption === "used") return " A model step translated it into the language you asked for.";
  if (ex.adaption === "capped") return " The reply stayed in English because the model-step limit for this hour is used up.";
  return " The reply stayed in English because no model step ran.";
};

export function explain(ex: Exchange): Meaning {
  if (ex.status === "lost-up") return { tone: "lost", title: "Your line never arrived.", body: "The band faded and the gateway heard nothing. This happens on real HF too. Key the same line again." };
  if (ex.status === "cut-up") return { tone: "lost", title: "A fade cut your line mid-send.", body: "The gateway got only part of it, so it did not act. Key the same line again." };
  if (ex.status === "lost-down" && !ex.reply) return { tone: "lost", title: "The reply was lost on the way back.", body: "The gateway answered, but the band dropped the reply. Key the same line again." };
  if (ex.status === "lost-down") return { tone: "lost", title: "The reply faded out.", body: "Only part of the reply arrived. Key the same line again for the whole of it." };

  if (ex.ghost) {
    const body = ex.reply.replace(/^ERR:/, "");
    if (/^NO SOURCE\b/.test(body) && /KEY NOT SET/.test(body)) {
      return { tone: "ghost", title: "The gateway could not look that up.", body: "Position lookups need an aprs.fi key, and this gateway reports that none is set. Every failure still names a line to try, so the ghost line offers one that works." };
    }
    if (/^NO SOURCE\b/.test(body)) {
      return { tone: "ghost", title: "The gateway had no source for that.", body: "HFAsk answers from six built-in emergency topics and then Wikipedia, and neither had a match. Try a topic like FLASH FLOOD." };
    }
    const hit = ERRORS.find(([code]) => body.startsWith(code));
    const key = ex.reply.includes(" KEY:") && !body.startsWith("TOO LONG") ? " The ghost line below names the exact line to key next." : "";
    if (hit) return { tone: "ghost", title: hit[1], body: hit[2] + (hit[2].includes("KEY:") || hit[2].includes("no line") ? "" : key) };
    return { tone: "ghost", title: "The gateway could not use that line.", body: `It sent a ghost line instead of guessing.${key}` };
  }

  const mods = [/PRI:(\w+)/.exec(ex.line)?.[1], /FMT:ICS213/.test(ex.line) ? "ICS-213" : null].filter(Boolean);
  const tag = mods.length ? ` It carried ${mods.join(" and ")}.` : "";
  if (ex.line.startsWith("WX:")) return { tone: "ok", title: "That is the forecast.", body: `${/\bCACHED\b/.test(ex.reply) ? "NOAA did not answer in time, so the gateway sent its last good forecast for that ZIP and marked its age." : "The gateway read live NOAA text for that ZIP and cut it to fit."}${langNote(ex)}${bytesNote(ex)}` };
  if (ex.line.startsWith("HFAsk:")) return { tone: "ok", title: "That is a short answer with its source.", body: `The gateway checked its built-in emergency topics first, then Wikipedia, and kept the source at the end.${langNote(ex)}${bytesNote(ex)}` };
  if (ex.line.startsWith("MSG:")) return { tone: "ok", title: "The message was accepted.", body: `The public gateway acknowledges it and stores nothing. A local gateway keeps it in a mailbox file.${tag}${bytesNote(ex)}` };
  if (ex.line.startsWith("EMAIL:")) return { tone: "ok", title: "The email was accepted.", body: `The public gateway sends nothing. A local gateway sends it, it goes to a local mail server.${tag}${bytesNote(ex)}` };
  if (ex.line.startsWith("POS:")) return { tone: "ok", title: "That is the station's last position.", body: `The gateway read it from aprs.fi.${bytesNote(ex)}` };
  return { tone: "ok", title: "The gateway answered.", body: `The reply passed the template, budget and Part 97 checks.${bytesNote(ex)}` };
}
