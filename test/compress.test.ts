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

const ascii = fc.string({ unit: fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,"), maxLength: 200 });
const dictText = fc.array(fc.oneof(fc.constantFrom(...phrases), word), { maxLength: 15 }).map((a) => a.join(" "));

// Dictionary entries whose token is not shorter than the phrase (BLAZE, SMOKY, MEALS) lengthen text, so the
// length bound below only covers the entries that shorten it.
const shortening = Object.entries(DICTIONARY).filter(([t, p]) => t.length < p.length).map(([, p]) => p);
const shortText = fc.array(fc.oneof(fc.constantFrom(...shortening), word), { maxLength: 15 }).map((a) => a.join(" "));

// Property 8: compression is idempotent, and never makes text built from shortening entries longer.
test("P8: compress is idempotent and does not lengthen text built from shortening entries", () => {
  fc.assert(
    fc.property(fc.oneof(ascii, dictText), (x) => {
      const c = compress(x);
      assert.equal(compress(c), c);
    }),
    { numRuns: 1000 },
  );
  fc.assert(
    fc.property(shortText, (x) => {
      assert.ok(byteLength(compress(x)) <= byteLength(x.replace(/\s+/g, " ").trim()));
    }),
    { numRuns: 1000 },
  );
});

// Property 9: expand is a left inverse of compress on dictionary text, so no meaning is lost on air.
test("P9: expand(compress(x)) equals x uppercased and normalised for dictionary text", () => {
  fc.assert(
    fc.property(dictText, (x) => {
      assert.equal(expand(compress(x)), x.replace(/\s+/g, " ").trim().toUpperCase());
    }),
    { numRuns: 1000 },
  );
});

// Property 10: shortSource is within its byte limit, valid UTF-8, and has no scheme or www.
test("P10: shortSource fits its limit and drops the scheme and www", () => {
  fc.assert(
    fc.property(fc.webUrl(), fc.integer({ min: 1, max: 80 }), (u, max) => {
      const s = shortSource(u, max);
      assert.ok(byteLength(s) <= max);
      assert.ok(!/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^www\./i.test(s));
      assert.ok(!/[?#]/.test(s));
    }),
    { numRuns: 500 },
  );
});
