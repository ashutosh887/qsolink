// Tests for dictionary compression, expansion and source shortening.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { compress, expand, shortSource, DICTIONARY } from "../src/compress.ts";
import { byteLength } from "../src/budget.ts";

const phrases = Object.values(DICTIONARY);
const tokens = new Set(Object.keys(DICTIONARY));

test("dictionary has at least 60 entries, tokens are uppercase and unambiguous", () => {
  assert.ok(Object.keys(DICTIONARY).length >= 60);
  const words = new Set(phrases.flatMap((p) => p.toUpperCase().split(/\s+/)));
  for (const t of tokens) {
    assert.match(t, /^[A-Z0-9]+$/);
    assert.ok(!words.has(t), `${t} equals a phrase word`);
  }
  assert.equal(new Set(phrases.map((p) => p.toUpperCase())).size, phrases.length);
});

test("compress replaces phrases, longest first, case-insensitive", () => {
  assert.equal(compress("Road Closed ahead"), "RDCLSD AHEAD");
  assert.equal(compress("no power"), "NOPWR");
  assert.equal(compress("power outage near the hospital"), "PWROUT NEAR THE HOSP");
  assert.equal(compress("hospitality"), "HOSPITALITY");
});

test("expand reverses compress", () => {
  assert.equal(expand("EVACRT OPEN"), "EVACUATION ROUTE OPEN");
});

const word = fc.stringMatching(/^[a-z]{3,8}$/).filter((w) => !tokens.has(w.toUpperCase()));
const piece = fc.oneof(fc.constantFrom(...phrases), word);

test("round trip: expand(compress(x)) equals uppercased, whitespace-normalised x", () => {
  fc.assert(
    fc.property(fc.array(piece, { minLength: 1, maxLength: 15 }), fc.constantFrom(" ", "  ", "\t", " \n "), (parts, sep) => {
      const x = parts.join(sep);
      assert.equal(expand(compress(x)), x.replace(/\s+/g, " ").trim().toUpperCase());
    }),
  );
});

test("shortSource trims host+path to 30 bytes", () => {
  assert.equal(shortSource("https://www.weather.gov/safety/tornado"), "weather.gov/safety/tornado");
  assert.equal(shortSource("https://example.org/"), "example.org");
  const long = shortSource("https://www.example.org/a/very/long/path/that/keeps/going?x=1");
  assert.ok(byteLength(long) <= 30);
  assert.ok(long.startsWith("example.org/a/very"));
});
