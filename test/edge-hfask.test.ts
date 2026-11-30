// Edge cases for the built-in HFAsk topics: a key matches a whole word, never the inside of another word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { staticSearch } from "../src/hfask.ts";

test("unrelated words that contain a key do not get emergency advice", async () => {
  for (const q of ["who won at waterloo", "how do i use powerpoint", "waterfall hikes", "empowerment talk", "watermelon recipes", "superpower movies"]) {
    const hit = await staticSearch(q);
    assert.equal(hit, null, `${q} -> ${hit?.answer}`);
  }
});

test("whole words, plurals and stems still hit the right topic", async () => {
  const cases: [string, RegExp][] = [
    ["is the water safe", /Boil water/],
    ["no power since noon", /Power outage/],
    ["power outage tips", /Power outage/],
    ["safe drinking", /Boil water/],
    ["Evacuation routes?", /Evacuation/],
    ["we must evacuate", /Evacuation/],
    ["flooding on route 9", /Flash flood/],
    ["tornadoes tonight", /Tornado/],
    ["first aid kit", /Bleeding/],
    ["he is bleeding", /Bleeding/],
    ["WATER", /Boil water/],
  ];
  for (const [q, re] of cases) assert.match((await staticSearch(q))?.answer ?? "", re, q);
});
