// Tests for the dictionary growth filter: model replies are stubbed, the filter decides.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { compress, DICTIONARY } from "../src/compress.ts";
import { byteLength } from "../src/budget.ts";
import { compressWith, corpusBytes, filterProposals, growDictionary, parseProposals } from "../src/dict-grow.ts";

const corpus = [
  "Rainfall totals near the river, rainfall amounts rising. Flood watch for the valley. Check on neighbours.",
  "Boil water and check on neighbours. Flood watch continues, rainfall heavy. Check on neighbours.",
  "Road closed at the river bridge crossing at dawn; flood watch ends tonight, rainfall easing.",
];

test("compressWith matches compress() for the published dictionary", () => {
  for (const t of corpus) assert.equal(compressWith(DICTIONARY, t), compress(t));
});

test("parseProposals reads fenced and wrapped JSON and ignores junk", () => {
  assert.deepEqual(parseProposals('```json\n[{"token":"flwtch","phrase":"flood  watch"}]\n```'), [{ token: "FLWTCH", phrase: "flood watch" }]);
  assert.deepEqual(parseProposals('{"entries":[{"token":"A1","phrase":"alpha one"},{"token":3}]}'), [{ token: "A1", phrase: "alpha one" }]);
  assert.deepEqual(parseProposals("no json here"), []);
  assert.deepEqual(parseProposals("[not json]"), []);
});

test("keeps a good entry and gives each rejection a reason", async () => {
  const stub = async () => [
    { token: "FLWTCH", phrase: "flood watch" },
    { token: "RNFL", phrase: "rainfall" },
    { token: "WX", phrase: "weather report" },
    { token: "XYZ", phrase: "weather" },
    { token: "LONGTOKENX", phrase: "tide" },
    { token: "WATER", phrase: "water supply" },
    { token: "RIVER", phrase: "bridge crossing at dawn" },
    { token: "ZZQ", phrase: "never appears anywhere" },
    { token: "TWICE", phrase: "river bridge crossing" },
    { token: "SENT", phrase: "totals near the river rainfall amounts" },
    { token: "BAD TOKEN", phrase: "check on neighbours" },
    { token: "NBRS", phrase: "neighbours" },
    { token: "MYWORD", phrase: "valley floor" },
  ];
  const r = await growDictionary(DICTIONARY, corpus, stub, new Set(["MYWORD"]));
  assert.deepEqual(r.kept.map((e) => e.token), ["FLWTCH", "RNFL", "NBRS"]);
  const why = Object.fromEntries(r.rejected.map((e) => [e.token, e.reason]));
  assert.equal(why.WX, "token already in dictionary");
  assert.equal(why.XYZ, "phrase already in dictionary");
  assert.equal(why.LONGTOKENX, "token is not shorter than phrase");
  assert.equal(why.WATER, "token is a word in an existing phrase");
  assert.equal(why.RIVER, "token is a word in the corpus");
  assert.equal(why.ZZQ, "phrase occurs fewer than 3 times in the corpus");
  assert.equal(why.TWICE, "phrase occurs fewer than 3 times in the corpus");
  assert.equal(why.SENT, "phrase is longer than 4 words");
  assert.equal(why["BAD TOKEN"], "token is not letters and digits");
  assert.equal(why.MYWORD, "token is a plain English word");
  assert.ok(r.bytesAfter < r.bytesBefore);
});

test("rejects a phrase that contains an existing token", () => {
  const r = filterProposals([{ token: "QQ", phrase: "wx alert tonight" }], DICTIONARY, ["WX alert tonight, WX alert tonight"]);
  assert.equal(r.rejected[0]?.reason, "phrase contains an existing token");
});

const word = fc.stringMatching(/^[a-z]{4,9}$/);
// Vocabulary first, so proposals name phrases that really occur (three copies of each line) and some get kept.
const scenario = fc
  .array(word, { minLength: 3, maxLength: 8 })
  .chain((vocab) => {
    const pick = fc.array(fc.constantFrom(...vocab), { minLength: 1, maxLength: 2 }).map((a) => a.join(" "));
    return fc.record({
      text: fc.array(fc.array(fc.constantFrom(...vocab), { minLength: 3, maxLength: 12 }).map((a) => a.join(" ")), { minLength: 1, maxLength: 4 }),
      proposals: fc.array(fc.record({ token: fc.stringMatching(/^[A-Z0-9]{1,6}$/), phrase: pick }), { maxLength: 12 }),
    });
  })
  .map(({ text, proposals }) => ({ text: [...text, ...text, ...text], proposals }));

// Every kept entry is shorter, collision-free and the corpus never grows, with a model that proposes anything.
test("property: kept entries shorten text, never collide, and never increase corpus bytes", () => {
  let keptTotal = 0;
  fc.assert(
    fc.property(scenario, ({ proposals, text }) => {
      const base = { ...DICTIONARY };
      const r = filterProposals(proposals, base, text);
      keptTotal += r.kept.length;
      const grown = { ...base, ...Object.fromEntries(r.kept.map((e) => [e.token, e.phrase])) };
      const phrases = Object.values(grown).map((p) => p.toUpperCase());
      assert.equal(Object.keys(grown).length, Object.keys(base).length + r.kept.length);
      assert.equal(new Set(phrases).size, phrases.length);
      const words = new Set(phrases.flatMap((p) => p.split(/\s+/)));
      const seen = new Set(text.flatMap((t) => t.toUpperCase().split(/\s+/)));
      for (const e of r.kept) {
        assert.ok(byteLength(e.token) < byteLength(e.phrase));
        assert.ok(!words.has(e.token) && !seen.has(e.token));
      }
      assert.ok(corpusBytes(grown, text) <= corpusBytes(base, text));
      assert.equal(corpusBytes(grown, text), r.bytesAfter);
      assert.ok(r.bytesAfter <= r.bytesBefore);
    }),
    { numRuns: 500 },
  );
  assert.ok(keptTotal > 0, "the property never exercised a kept entry");
});
