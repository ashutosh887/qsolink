// Plain-substitution compression using the published dictionary, plus source-URL shortening.
import { readFileSync } from "node:fs";
import { byteLength } from "./budget.ts";

// Published dictionary (dict/dictionary.json): token -> plain English phrase. Plain substitution only (97.309(a)(4)).
type Dictionary = Record<string, string>;

export const DICTIONARY: Dictionary = JSON.parse(
  readFileSync(new URL("../dict/dictionary.json", import.meta.url), "utf8"),
);

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const B = "(?<![A-Za-z0-9])";
const E = "(?![A-Za-z0-9])";

function build(dict: Dictionary) {
  const toks = Object.entries(dict).map(([t, p]) => [t.toUpperCase(), norm(p).toUpperCase()] as const);
  const byPhrase = [...toks].sort((a, b) => b[1].length - a[1].length);
  const phraseToTok = new Map(byPhrase.map(([t, p]) => [p, t]));
  const tokToPhrase = new Map(toks);
  const phraseRe = new RegExp(
    `${B}(?:${byPhrase.map(([, p]) => esc(p)).join("|")})${E}`, "gi");
  const tokRe = new RegExp(`${B}(?:${toks.map(([t]) => esc(t)).sort((a, b) => b.length - a.length).join("|")})${E}`, "g");
  return { phraseToTok, tokToPhrase, phraseRe, tokRe };
}

const T = build(DICTIONARY);

export function compress(text: string): string {
  return norm(text).toUpperCase().replace(T.phraseRe, (m) => T.phraseToTok.get(m) ?? m);
}

export function expand(text: string): string {
  return norm(text).toUpperCase().replace(T.tokRe, (m) => T.tokToPhrase.get(m) ?? m);
}

// Host (without www) plus path, no scheme, no trailing slash, at most max bytes.
export function shortSource(url: string, max = 30): string {
  const s = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  let out = "";
  for (const ch of s) {
    if (byteLength(out + ch) > max) break;
    out += ch;
  }
  return out;
}
