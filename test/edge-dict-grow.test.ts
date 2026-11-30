// Edge cases for dictionary growth: only WX and HFAsk reply text may reach a hosted model, and bad rows are skipped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trafficTexts } from "../src/dict-grow.ts";

test("trafficTexts keeps WX and HFAsk reply text and nothing else", () => {
  const log = [
    JSON.stringify({ template: "WX", reply: "Today: Rain, 49F N0CALL" }),
    JSON.stringify({ template: "HFAsk", reply: "Boil water N0CALL" }),
    JSON.stringify({ template: "MSG", reply: "STORED MSG M1 FOR W1AW N0CALL", ghost: "MSG:W1AW:SECRET BODY" }),
    JSON.stringify({ template: "EMAIL", reply: "SENT EMAIL TO a@b.org", ghost: "EMAIL:a@b.org:S:BODY" }),
    JSON.stringify({ template: "POS", reply: "W1AW at 1,2" }),
    JSON.stringify({ template: "WX", ghost: "WX:97035", callsign: "W1AW" }),
  ].join("\n");
  assert.deepEqual(trafficTexts(log), ["Today: Rain, 49F N0CALL", "Boil water N0CALL"]);
});

test("trafficTexts skips bad rows instead of throwing", () => {
  const log = ["{not json", "", "null", "42", "[]", '"s"', JSON.stringify({ template: "WX", reply: 7 }), JSON.stringify({ template: "WX", reply: "OK N0CALL" }), '{"template":"WX","reply":"cut'].join("\n");
  assert.deepEqual(trafficTexts(log), ["OK N0CALL"]);
  assert.deepEqual(trafficTexts(""), []);
});

test("the grow script reads traffic only behind --include-traffic and never names the provider in prose", () => {
  const src = readFileSync("scripts/grow-dict.mjs", "utf8");
  assert.match(src, /--include-traffic/);
  assert.match(src, /trafficTexts\(/);
  assert.ok(!/Object\.values\(row\)/.test(src), "no whole-row string dump");
  assert.ok(!/Adaption Labs/i.test(src.split("\n")[0]));
});
