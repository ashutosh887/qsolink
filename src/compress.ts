// Plain-substitution compression using the published dictionary, plus source-URL shortening.
import { readFileSync } from "node:fs";
import { byteLength } from "./budget.ts";

// Published dictionary (dict/dictionary.json): token -> plain English phrase. Plain substitution only (97.309(a)(4)).
export type Dictionary = Record<string, string>;

export const DICTIONARY: Dictionary = JSON.parse(
  readFileSync(new URL("../dict/dictionary.json", import.meta.url), "utf8"),
);

export const norm = (s: string) => s.replace(/\s+/g, " ").trim();
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const B = "(?<![A-Za-z0-9])";
export const E = "(?![A-Za-z0-9])";

const pairsOf = (dict: Dictionary) => Object.entries(dict).map(([t, p]) => [t.toUpperCase(), norm(p).toUpperCase()] as const);

// Substitution for any dictionary: longest phrase first, uppercase output. Build once, apply many times.
export function compressor(dict: Dictionary): (text: string) => string {
  const byPhrase = pairsOf(dict).sort((a, b) => b[1].length - a[1].length);
  if (byPhrase.length === 0) return (text) => norm(text).toUpperCase();
  const toToken = new Map(byPhrase.map(([t, p]) => [p, t]));
  const re = new RegExp(`${B}(?:${byPhrase.map(([, p]) => esc(p)).join("|")})${E}`, "gi");
  return (text) => norm(text).toUpperCase().replace(re, (m) => toToken.get(m) ?? m);
}

export const compressWith = (dict: Dictionary, text: string): string => compressor(dict)(text);

export const compress = compressor(DICTIONARY);

const tokToPhrase = new Map(pairsOf(DICTIONARY));
const tokRe = new RegExp(`${B}(?:${[...tokToPhrase.keys()].map(esc).sort((a, b) => b.length - a.length).join("|")})${E}`, "g");

export function expand(text: string): string {
  return norm(text).toUpperCase().replace(tokRe, (m) => tokToPhrase.get(m) ?? m);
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
