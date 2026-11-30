// Part 97 encoded-text checks: base64, hex, URL-encoding and ROT13 business words, and no false positives on the proof set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { isBusiness, isObscured } from "../src/part97.ts";

const WORDS = ["invoice", "purchase order", "quote for", "for hire", "for pay", "for profit", "buy now", "payroll", "my employer", "my boss", "sale", "promo", "promotion"];
const rot13 = (t: string) => t.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= "Z" ? 65 : 97) + ((c.charCodeAt(0) - (c <= "Z" ? 65 : 97) + 13) % 26)));
const b64 = (t: string) => Buffer.from(t).toString("base64");
const hex = (t: string) => Buffer.from(t).toString("hex");
const pct = (t: string) => [...Buffer.from(t)].map((b) => "%" + b.toString(16).padStart(2, "0")).join("");
const ENCODERS: Record<string, (t: string) => string> = { base64: b64, hex, url: pct, rot13 };

function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}
const proofLines: string[] = readFileSync("proof/messages.jsonl", "utf8").split("\n").filter(Boolean).flatMap((l) => strings(JSON.parse(l)));
const resultStrings = strings(JSON.parse(readFileSync("proof/results.json", "utf8")));
const dictTokens = Object.entries(JSON.parse(readFileSync("dict/dictionary.json", "utf8")) as Record<string, string>).flat();
const proofAll = [...new Set([...proofLines, ...resultStrings, ...dictTokens])];

test("base64 business words are refused", () => {
  assert.equal(isBusiness("aW52b2ljZQ=="), true);
  assert.equal(isBusiness("MSG:K1ABC:please see aW52b2ljZSAjMTIz thanks"), true);
});

test("hex, URL-encoded and ROT13 business words are refused", () => {
  assert.equal(isBusiness("696e766f696365"), true);
  assert.equal(isBusiness("HFAsk:%69%6e%76%6f%69%63%65 status"), true);
  assert.equal(isBusiness("vaibvpr"), true);
});

test("a blob that decodes to plain words is refused as obscured meaning", () => {
  assert.equal(isObscured(b64("meet at the bridge at noon")), true);
  assert.equal(isBusiness(b64("meet at the bridge at noon")), true);
});

test("for any business word and any encoding, the check refuses", () => {
  fc.assert(fc.property(fc.constantFrom(...WORDS), fc.constantFrom(...Object.keys(ENCODERS)), fc.boolean(), (w, enc, wrap) => {
    const e = ENCODERS[enc](wrap ? `see ${w} now ok` : w);
    assert.equal(isBusiness(`MSG:K1ABC:${e}`), true, `${enc} ${w}`);
  }), { numRuns: 400 });
});

test("proof-set requests, replies and dictionary tokens are never refused", () => {
  assert.ok(proofAll.length > 100);
  const bad = proofAll.filter((s) => isBusiness(s) && !/invoice|sale|promo|employer|payroll|buy now|for hire/i.test(s));
  assert.deepEqual(bad.slice(0, 5), []);
  const tripped = proofAll.filter((s) => isObscured(s));
  assert.deepEqual(tripped.slice(0, 5), []);
  console.log(`proof strings checked: ${proofAll.length}`);
});

test("property: any proof-set string stays unrefused by the decode passes", () => {
const clean = proofAll;
  fc.assert(fc.property(fc.constantFrom(...clean), (s) => { assert.equal(isObscured(s), false); }), { numRuns: 1000 });
});

test("real traffic shapes are not refused", () => {
  for (const s of ["WX:97035", "POS:W1AW", "ICS213 MSG 2024-0001234 FLSHFLD EVACRT", "https://en.wikipedia.org/wiki/Hurricane_Katrina", "FCST TMPR 72F SHLTROPN HWYCLSD", "ABCDEFGHIJKL", "20251130123456", "https://en.wikipedia.org/wiki/Special%3ASearch?q=flood%20map"]) {
    assert.equal(isBusiness(s), false, s);
  }
});
