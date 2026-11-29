import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/templates.ts";
// @ts-ignore plain ES module without types
import { loadMessages, runProof } from "../proof/run.mjs";

const msgs: { id: string; template: string; line: string; intended: string; malformed: boolean; expect: string }[] = loadMessages();

test("messages.jsonl: 200 lines, 40 per template, 30 malformed (6 per template)", () => {
  assert.equal(msgs.length, 200);
  assert.equal(new Set(msgs.map((m) => m.id)).size, 200);
  assert.equal(new Set(msgs.map((m) => m.line)).size, 200);
  for (const t of ["WX", "POS", "EMAIL", "MSG", "HFAsk"]) {
    const of = msgs.filter((m) => m.template === t);
    assert.equal(of.length, 40, t);
    assert.equal(of.filter((m) => m.malformed).length, 6, t);
  }
  assert.equal(msgs.filter((m) => m.malformed).length, 30);
});

test("messages.jsonl: malformed flag and expect agree with the parser", () => {
  for (const m of msgs) {
    assert.equal(parse(m.line).ok, !m.malformed, m.line);
    assert.equal(m.expect, m.malformed ? "ghost" : "ok");
    assert.ok(parse(m.intended).ok, m.intended);
  }
  const zips = msgs.filter((m) => m.template === "WX" && !m.malformed).map((m) => m.line);
  assert.equal(new Set(zips).size, zips.length);
});

test("run.mjs with 1 run: both modes, labelled stub and simulated, every QSOLink reply within budget", async () => {
  const res = await runProof({ runs: 1 });
  assert.match(res.labels.agent, /^Stub\./);
  assert.match(res.labels.link, /^Simulated\./);
  assert.ok(res.modes.baseline && res.modes.qsolink);
  assert.equal(res.modes.qsolink.runs.length, 1);
  assert.equal(res.modes.qsolink.stats.repliesWithinBudgetShare.mean, 1);
  assert.equal(res.modes.qsolink.stats.repliesEndWithCallsignShare.mean, 1);
  assert.equal(res.modes.baseline.stats.malformedResolvedShare.mean, 0);
  assert.equal(res.ghostQuality.keyParsesShare, 1);
});

test("proof: every step of the stub-model Adaption run passes its code checks", async () => {
  const res = await runProof({ runs: 1 });
  const a = res.adaption;
  assert.equal(a.lang.within, a.lang.requests);
  assert.equal(a.lang.signed, a.lang.requests);
  assert.equal(a.lang.numbersKept, a.lang.requests);
  assert.equal(a.lang.translated + a.lang.keptEnglish, a.lang.requests);
  assert.equal(a.squeeze.numbersKept, a.squeeze.squeezed);
  assert.equal(a.suggest.parses, a.suggest.suggested);
  assert.equal(a.claims.flagged + a.claims.rewriteUsed, a.claims.checked);
  assert.ok(a.squeeze.squeezed > 0 && a.lang.translated > 0 && a.claims.flagged > 0);
});

test("Part 97 folding refuses none of the 200 proof request lines or their intended lines", async () => {
  const { isBusiness } = await import("../src/part97.ts");
  for (const m of msgs) {
    assert.equal(isBusiness(m.line), false, m.line);
    assert.equal(isBusiness(m.intended), false, m.intended);
  }
});
