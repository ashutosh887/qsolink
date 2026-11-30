// Property tests for the model-steps spec: caps, one quota unit per request, squeeze pass limit, number check and env parsing.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  createAdaption, createQuota, keepsNumbers, limitAdaption, quotaFromEnv, squeezeModelFrom, MODELS, type Adaption,
} from "../src/adaption.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// A sequence of take() calls: an IP out of four and the time elapsed since the previous call.
const takes = fc.array(fc.record({ ip: fc.constantFrom("a", "b", "c", "d"), dt: fc.integer({ min: 0, max: 2 * HOUR }) }), { maxLength: 120 });

test("MS-1: the quota never admits more than its per-IP, global or daily cap inside any window", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 12 }), fc.integer({ min: 0, max: 30 }), takes, (perIp, global, daily, seq) => {
      let t = 0;
      const q = createQuota({ perIp, global, daily, now: () => t });
      const admitted: { ip: string; t: number }[] = [];
      for (const { ip, dt } of seq) {
        t += dt;
        if (q.take(ip)) admitted.push({ ip, t });
      }
      for (const a of admitted) {
        const inHour = admitted.filter((b) => b.t <= a.t && a.t - b.t < HOUR);
        assert.ok(inHour.length <= global);
        assert.ok(inHour.filter((b) => b.ip === a.ip).length <= perIp);
        assert.ok(admitted.filter((b) => b.t <= a.t && a.t - b.t < DAY).length <= daily);
      }
    }),
    { numRuns: 300 },
  );
});

test("MS-2: a refused request is refused again until a unit frees, so the cap is not bypassed by retrying", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 20 }), (cap, retries) => {
      const q = createQuota({ perIp: cap, global: 1000, now: () => 0 });
      for (let i = 0; i < cap; i++) assert.ok(q.take("x"));
      for (let i = 0; i < retries; i++) assert.equal(q.take("x"), false);
    }),
  );
});

const fake = () => {
  const calls = { n: 0 };
  const ai: Adaption = {
    translate: async () => (calls.n++, "t"),
    squeeze: async () => (calls.n++, "s"),
    suggest: async () => (calls.n++, "g"),
    flaggedClaims: async () => (calls.n++, []),
  };
  return { ai, calls };
};

test("MS-3: one request takes at most one quota unit however many model calls it makes, and a refused request makes none", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.constantFrom("translate", "squeeze", "suggest", "claims"), { minLength: 1, maxLength: 12 }), fc.boolean(), async (steps, open) => {
      let taken = 0;
      const { ai, calls } = fake();
      const lim = limitAdaption(ai, { take: () => (taken++, open) }, "ip");
      assert.equal(lim.use(), null);
      for (const s of steps) {
        if (s === "translate") await lim.adaption.translate("r", "TL", "K1ABC", 100);
        else if (s === "squeeze") await lim.adaption.squeeze("x", 10);
        else if (s === "suggest") await lim.adaption.suggest("x", 10);
        else await lim.adaption.flaggedClaims("s", "r");
      }
      assert.equal(taken, 1);
      assert.equal(lim.use(), open ? "used" : "capped");
      assert.equal(calls.n, open ? steps.length : 0);
    }),
  );
});

test("MS-4: squeeze makes at most three model calls for any model output and any text", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string({ maxLength: 200 }), fc.string({ maxLength: 200 }), fc.integer({ min: 1, max: 300 }), fc.boolean(), async (text, out, max, fail) => {
      let n = 0;
      const f = (async () => {
        n++;
        if (fail) throw new TypeError("down");
        return Response.json({ choices: [{ message: { content: out }, finish_reason: "stop" }] });
      }) as unknown as typeof fetch;
      await createAdaption({ apiKey: "k", fetch: f }).squeeze(text, max);
      assert.ok(n <= 3);
    }),
    { numRuns: 200 },
  );
});

test("MS-5: keepsNumbers is reflexive, survives added text and fails when a digit run of the source is missing", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 80 }), fc.string({ maxLength: 40 }), (s, extra) => {
      assert.ok(keepsNumbers(s, s));
      assert.ok(keepsNumbers(s, `${extra} ${s} ${extra}`));
    }),
  );
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 99999 }), fc.string({ maxLength: 40 }).filter((x) => !/\d/.test(x)), (n, words) => {
      assert.equal(keepsNumbers(`${words} ${n}`, words), false);
    }),
  );
});

test("MS-6: cap env values that are not non-negative integers fall back to the defaults, and valid ones are used exactly", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 12 }), (raw) => {
      const q = quotaFromEnv({ QSOLINK_ADAPTION_PER_IP_HOUR: raw, QSOLINK_ADAPTION_GLOBAL_HOUR: "1000", QSOLINK_ADAPTION_DAILY: "1000" });
      const v = Number(raw);
      const valid = raw !== "" && Number.isInteger(v) && v >= 0;
      const expected = valid ? v : 3;
      let ok = 0;
      while (ok < 50 && q.take("ip")) ok++;
      assert.equal(ok, Math.min(expected, 50));
    }),
    { numRuns: 300 },
  );
});

test("MS-7: the squeeze model is the trimmed env value, the gemma alias or the default, and never empty", () => {
  fc.assert(
    fc.property(fc.option(fc.string({ maxLength: 30 }), { nil: undefined }), (v) => {
      const got = squeezeModelFrom({ QSOLINK_SQUEEZE_MODEL: v });
      assert.ok(got.length > 0);
      const t = v?.trim();
      if (!t) assert.equal(got, MODELS.squeeze);
      else if (t === "gemma") assert.equal(got, "gemma-4-31b-it");
      else assert.equal(got, t);
    }),
  );
});
