// Edge cases for model steps: one overall deadline per request, abort threading, and the model-free fallback.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAdaption, createQuota, limitAdaption, deadlineFromEnv, DEADLINE_MS, type Adaption } from "../src/adaption.ts";

const never = (seen: { signals: AbortSignal[] }): Adaption => {
  const hang = (signal?: AbortSignal) => { if (signal) seen.signals.push(signal); return new Promise<never>(() => {}); };
  return {
    translate: (_r, _l, _c, _m, s) => hang(s),
    squeeze: (_t, _m, s) => hang(s),
    suggest: (_t, _m, s) => hang(s),
    flaggedClaims: (_s, _r, s) => hang(s),
  };
};

test("a model step that never answers is cut at the request deadline and returns null", async () => {
  const seen = { signals: [] as AbortSignal[] };
  const g = limitAdaption(never(seen), createQuota({ perIp: 5, global: 5 }), "1.2.3.4", 60);
  const t0 = Date.now();
  assert.equal(await g.adaption.squeeze("text", 100), null);
  assert.ok(Date.now() - t0 < 1000, "returned near the deadline");
  assert.equal(g.use(), "used");
  assert.ok(seen.signals[0].aborted, "the signal handed to the model call is aborted");
});

test("after the deadline every later step returns null at once and takes no quota", async () => {
  const seen = { signals: [] as AbortSignal[] };
  let takes = 0;
  const quota = { take: () => (takes++, true) };
  const g = limitAdaption(never(seen), quota, "ip", 20);
  await g.adaption.suggest("x", 100);
  const t0 = Date.now();
  assert.equal(await g.adaption.translate("r", "TL", "N0CALL", 100), null);
  assert.equal(await g.adaption.flaggedClaims("a", "b"), null);
  assert.ok(Date.now() - t0 < 50);
  assert.equal(takes, 1);
});

test("the deadline is shared: three slow steps together stay near one deadline", async () => {
  const seen = { signals: [] as AbortSignal[] };
  const g = limitAdaption(never(seen), createQuota({ perIp: 5, global: 5 }), "ip", 80);
  const t0 = Date.now();
  await g.adaption.squeeze("a", 100);
  await g.adaption.squeeze("b", 100);
  await g.adaption.flaggedClaims("a", "b");
  assert.ok(Date.now() - t0 < 500, `took ${Date.now() - t0} ms`);
});

test("a capped request still returns null without calling the model", async () => {
  const seen = { signals: [] as AbortSignal[] };
  const g = limitAdaption(never(seen), createQuota({ perIp: 0, global: 5 }), "ip", 1000);
  assert.equal(await g.adaption.squeeze("a", 100), null);
  assert.equal(g.use(), "capped");
  assert.equal(seen.signals.length, 0);
});

test("a model call that throws becomes null", async () => {
  const boom: Adaption = { ...never({ signals: [] }), squeeze: async () => { throw new Error("x"); } };
  const g = limitAdaption(boom, createQuota({ perIp: 5, global: 5 }), "ip", 1000);
  assert.equal(await g.adaption.squeeze("a", 100), null);
});

test("createAdaption aborts its HTTP call when the request signal aborts", async () => {
  let sawAbort = false;
  const f = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => { sawAbort = true; reject(new Error("aborted")); });
    })) as unknown as typeof fetch;
  const ad = createAdaption({ apiKey: "k", fetch: f, timeoutMs: 10_000 });
  const ctl = new AbortController();
  const p = ad.suggest("hello", 100, ctl.signal);
  setTimeout(() => ctl.abort(), 20);
  assert.equal(await p, null);
  assert.ok(sawAbort);
});

test("squeeze stops between passes once the signal has aborted", async () => {
  let calls = 0;
  const f = (async () => { calls++; return new Response(JSON.stringify({ choices: [{ message: { content: "x".repeat(900) }, finish_reason: "stop" }] })); }) as unknown as typeof fetch;
  const ad = createAdaption({ apiKey: "k", fetch: f });
  const ctl = new AbortController();
  ctl.abort();
  assert.equal(await ad.squeeze("long text 123", 50, ctl.signal), null);
  assert.equal(calls, 0);
});

test("the deadline defaults to 20 s and reads QSOLINK_MODEL_DEADLINE_MS", () => {
  assert.equal(DEADLINE_MS, 20_000);
  assert.equal(deadlineFromEnv({}), 20_000);
  assert.equal(deadlineFromEnv({ QSOLINK_MODEL_DEADLINE_MS: "5000" }), 5000);
  for (const bad of ["", "0", "-1", "abc", "NaN"]) assert.equal(deadlineFromEnv({ QSOLINK_MODEL_DEADLINE_MS: bad }), 20_000, bad);
});
