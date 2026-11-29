// Tests for the Adaption Labs steps: code checks, fallbacks, LANG parsing and properties. Fetch is stubbed; nothing calls the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  adaptionFromEnv, checkSuggestion, createAdaption, createQuota, limitAdaption, quotaFromEnv, keepsNumbers, MODELS, type Adaption,
} from "../src/adaption.ts";
import { handle, type Agent } from "../src/gateway.ts";
import { hfaskAgent } from "../src/hfask.ts";
import { byteLength, budgetFor } from "../src/budget.ts";
import { LANGS, parse, splitLang, type Lang } from "../src/templates.ts";

const CS = "K1ABC";
const KEY = "test-key-not-real";

interface Call { effort: string; url: string; model: string; system: string; user: string; auth: string | null; maxTokens: number }

// A fetch stub that answers every chat call with whatever `say` returns for that call, and records the calls.
function stub(say: (c: Call) => string | null | Response) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const c: Call = {
      effort: body.reasoning_effort, url, model: body.model, system: body.messages[0].content, user: body.messages[1].content,
      auth: new Headers(init.headers).get("authorization"), maxTokens: body.max_tokens,
    };
    calls.push(c);
    const out = say(c);
    if (out instanceof Response) return out;
    if (out === null) throw new TypeError("network down");
    return Response.json({ choices: [{ message: { content: out }, finish_reason: "stop" }] });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const client = (say: (c: Call) => string | null | Response, timeoutMs?: number) => {
  const s = stub(say);
  return { ...s, ai: createAdaption({ apiKey: KEY, fetch: s.f, timeoutMs }) };
};

const SRC = "WX 97035 TONIGHT CLOUDY 44F WIND 5MPH. TOMORROW 49F WIND 3MPH. K1ABC";
const echoAgent: Agent = async () => SRC.replace(/ K1ABC$/, "");
const LONG = "Typhoon shelter: go to Palo school, 3 days of water, waves 3 m by 06:00, use Route 1. ".repeat(4).trim();
const longAgent: Agent = async () => LONG;

test("client sends the key as a bearer token, the documented model and max_tokens of at least 6000", async () => {
  const { ai, calls } = client(() => "WX:97035");
  await ai.suggest("weather for 97035 please", 160);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.prod.adaptionlabs.ai/api/v1/chat/completions");
  assert.equal(calls[0].auth, `Bearer ${KEY}`);
  assert.equal(calls[0].model, MODELS.suggest);
  assert.ok(calls[0].maxTokens >= 6000);
  assert.equal(calls[0].effort, "low");
  assert.ok(!JSON.stringify(calls[0]).replace(`Bearer ${KEY}`, "").includes(KEY));
});

test("each step uses its documented model", async () => {
  const { ai, calls } = client((c) => (c.model === MODELS.claims && c.system.startsWith("You check") ? "[]" : "x 97035 K1ABC"));
  await ai.translate(SRC, "TL", CS, 256);
  await ai.squeeze("a 5", 100);
  await ai.suggest("97035", 100);
  await ai.flaggedClaims("s", "r");
  assert.deepEqual(calls.map((c) => c.model), [MODELS.translate, MODELS.squeeze, MODELS.squeeze, MODELS.squeeze, MODELS.suggest, MODELS.claims]);
  assert.equal(MODELS.translate, "nemotron-SEA-LION-v4.8-120b-a12b");
  assert.equal(MODELS.squeeze, "glm-5.3-flash");
  assert.equal(MODELS.suggest, "glm-5.3-flash");
});

test("think blocks and line breaks are removed from model output", async () => {
  const { ai } = client(() => "<think>hmm 12</think>\nWX:97035\n");
  assert.equal(await ai.suggest("97035", 100), "WX:97035");
});

test("failures return null: network error, status, bad shape, cut-off output, timeout", async () => {
  const bad: (string | null | Response)[] = [
    null,
    new Response("nope", { status: 500 }),
    new Response("not json", { status: 200 }),
    Response.json({ choices: [] }),
    Response.json({ choices: [{ message: { content: "WX:97035" }, finish_reason: "length" }] }),
    Response.json({ choices: [{ message: { content: null } }] }),
  ];
  for (const b of bad) assert.equal(await client(() => b).ai.suggest("97035", 100), null);
  const hang = createAdaption({ apiKey: KEY, timeoutMs: 20, fetch: ((_u: string, init: RequestInit) =>
    new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch });
  assert.equal(await hang.suggest("97035", 100), null);
});

test("translate keeps the output only when it fits, is signed once and keeps every number and SRC tag", async () => {
  const ok = "WX 97035 NGAYONG GABI MALABO 44F HANGIN 5MPH. BUKAS 49F HANGIN 3MPH. K1ABC";
  assert.equal(await client(() => ok).ai.translate(SRC, "TL", CS, 256), ok);
  for (const out of [ok.replace("44F", "45F"), ok.replace(/ K1ABC$/, ""), ok + " K1ABC", ok.replace("97035", "ninety"), "x".repeat(300) + " K1ABC", ""]) {
    assert.equal(await client(() => out).ai.translate(SRC, "TL", CS, 256), null, out.slice(0, 40));
  }
  const withSrc = "ANSWER 5 SRC:ready.gov/water K1ABC";
  assert.equal(await client(() => "JAWAB 5 K1ABC").ai.translate(withSrc, "ID", CS, 256), null);
  assert.equal(await client(() => "JAWAB 5 SRC:ready.gov/water K1ABC").ai.translate(withSrc, "ID", CS, 256), "JAWAB 5 SRC:ready.gov/water K1ABC");
});

test("squeeze keeps the output only when it fits and keeps every number", async () => {
  assert.equal(await client(() => "Go to Palo school, 3 days water, 3 m waves by 06:00, Route 1.").ai.squeeze(LONG, 100), "Go to Palo school, 3 days water, 3 m waves by 06:00, Route 1.");
  assert.equal(await client(() => "Go to Palo school.").ai.squeeze(LONG, 100), null);
  assert.equal(await client(() => "x".repeat(200) + " 3 1 06 00").ai.squeeze(LONG, 100), null);
});

test("squeeze asks again with a tighter limit, up to three passes, and names the numbers that must stay", async () => {
  const answers = ["x".repeat(200) + " 3 1 06 00", "Go to Palo school, 3 days water, 3 m waves by 06:00, Route 1."];
  const { ai, calls } = client(() => answers.shift() ?? null);
  assert.equal(await ai.squeeze(LONG, 100), "Go to Palo school, 3 days water, 3 m waves by 06:00, Route 1.");
  assert.match(calls[0].system, /at most 70 characters/);
  assert.match(calls[1].system, /at most 50 characters/);
  assert.match(calls[0].system, /These numbers must stay, each as its own digits: 3, 06, 00, 1\./);
});

test("suggest keeps only lines the parser accepts, with no invented address, callsign or number", async () => {
  const text = "hey can u tell my sister at ana.r@example.com that we are safe at the school shelter";
  const good = "EMAIL:ana.r@example.com:Safe at shelter:We are safe at the school shelter";
  assert.equal(await client(() => good).ai.suggest(text, 160), good);
  for (const out of ["NONE", "hello", "EMAIL:bob@example.com:Safe:We are safe", "WX:12345", "EMAIL:ana.r@example.com:Safe", good + "x".repeat(200)]) {
    assert.equal(await client(() => out).ai.suggest(text, 160), null, out.slice(0, 30));
  }
  assert.equal(checkSuggestion("call W1AW now", "MSG:W1AW:HELLO", 100), true);
  assert.equal(checkSuggestion("call W1AW now", "MSG:K7ABC:HELLO", 100), false);
});

test("flaggedClaims parses a JSON array and rejects anything else", async () => {
  assert.deepEqual(await client(() => "[]").ai.flaggedClaims("s", "r"), []);
  assert.deepEqual(await client(() => 'Claims: ["boats leave at 7"]').ai.flaggedClaims("s", "r"), ["boats leave at 7"]);
  for (const out of ["fine", "[1,2]", "[unclosed", null]) assert.equal(await client(() => out).ai.flaggedClaims("s", "r"), null);
});

test("adaptionFromEnv is off without the key or without QSOLINK_ADAPTION=1", () => {
  assert.equal(adaptionFromEnv({}), null);
  assert.equal(adaptionFromEnv({ ADAPTION_API_KEY: KEY }), null);
  assert.equal(adaptionFromEnv({ QSOLINK_ADAPTION: "1" }), null);
  assert.equal(adaptionFromEnv({ ADAPTION_API_KEY: KEY, QSOLINK_ADAPTION: "0" }), null);
  assert.ok(adaptionFromEnv({ ADAPTION_API_KEY: KEY, QSOLINK_ADAPTION: "1" }));
});

// ---- Feature 1: LANG ----

test("splitLang: a valid code is split off; a bad code names the line without it; a case slip names the corrected line", () => {
  assert.deepEqual(splitLang("WX:97035 LANG:TL"), { ok: true, line: "WX:97035", lang: "TL" });
  assert.deepEqual(splitLang("WX:97035"), { ok: true, line: "WX:97035", lang: null });
  const bad = splitLang("WX:97035 LANG:XX");
  assert.ok(!bad.ok && bad.ghost === "ERR:BAD LANG TL ID MS VI TH ES KEY:WX:97035");
  const slip = splitLang("WX:97035 LANG:tl");
  assert.ok(!slip.ok && slip.ghost === "ERR:CASE KEY:WX:97035 LANG:TL");
  const label = splitLang("WX:97035 lang:TL");
  assert.ok(!label.ok && label.ghost === "ERR:CASE KEY:WX:97035 LANG:TL");
  const empty = splitLang("WX:97035 LANG:");
  assert.ok(!empty.ok);
  assert.deepEqual(splitLang("WX:9703 LANG:TL"), { ok: true, line: "WX:9703", lang: "TL" });
  for (const code of ["TL", "ID", "MS", "VI", "TH", "ES"]) assert.ok(code in LANGS);
});

test("LANG: a translation that passes the check replaces the English reply", async () => {
  const tl = "WX 97035 NGAYONG GABI MALABO 44F HANGIN 5MPH. BUKAS 49F HANGIN 3MPH. K1ABC";
  const { ai, calls } = client(() => tl);
  const r = await handle("WX:97035 LANG:TL", { agent: echoAgent, callsign: CS, adaption: ai });
  assert.equal(r, tl);
  assert.equal(calls.length, 1);
  assert.match(calls[0].system, /Tagalog/);
  assert.match(calls[0].user, /44F/);
});

test("LANG: a failed check or a failed call sends today's English reply", async () => {
  const english = await handle("WX:97035", { agent: echoAgent, callsign: CS });
  for (const out of [null, "NGAYONG GABI 44F K1ABC", "x".repeat(400) + " K1ABC", "WX 97035 NGAYONG 44F 49F 5 3"]) {
    const r = await handle("WX:97035 LANG:TL", { agent: echoAgent, callsign: CS, adaption: client(() => out).ai });
    assert.equal(r, english);
  }
});

test("LANG: without a client the suffix is accepted and the reply stays English", async () => {
  assert.equal(await handle("WX:97035 LANG:TL", { agent: echoAgent, callsign: CS }), await handle("WX:97035", { agent: echoAgent, callsign: CS }));
});

test("LANG: ghost lines and refusals are never sent to the model", async () => {
  const { ai, calls } = client(() => "x K1ABC");
  const lines = ["WX:9703 LANG:TL", "WX:97035 LANG:XX", "EMAIL:a@b.org:INVOICE:pay now LANG:TL"];
  for (const l of lines) assert.match(await handle(l, { agent: echoAgent, callsign: CS, adaption: ai }), /^ERR:/);
  assert.equal(calls.length, 0);
  const none = await handle("WX:97035 LANG:TL", { agent: async () => null, callsign: CS, adaption: ai });
  assert.equal(none, "ERR:NO SOURCE KEY:WX:97035 LANG:TL K1ABC");
  assert.equal(calls.length, 0);
});

test("LANG: a bad code gets a ghost line naming the line to key", async () => {
  const r = await handle("WX:97035 LANG:XX", { agent: echoAgent, callsign: CS });
  assert.equal(r, "ERR:BAD LANG TL ID MS VI TH ES KEY:WX:97035 K1ABC");
  assert.equal(await handle("WX:97035 LANG:tl", { agent: echoAgent, callsign: CS }), "ERR:CASE KEY:WX:97035 LANG:TL K1ABC");
});

// ---- Feature 2: squeeze ----

test("squeeze: text that would be cut is replaced by a rewrite that fits and keeps its numbers", async () => {
  const short = "Go to Palo school, 3 days of water, waves 3 m by 06:00, Route 1.";
  const { ai, calls } = client(() => short);
  const r = await handle("HFAsk:TYPHOON", { agent: longAgent, callsign: CS, adaption: ai });
  assert.equal(r, `${short} ${CS}`);
  assert.ok(!r.includes("TX CUT"));
  assert.equal(calls[0].model, MODELS.squeeze);
  assert.match(calls[0].system, /at most 1\d\d characters/);
});

test("squeeze: a rewrite that is too long or loses a number leaves today's cut", async () => {
  const today = await handle("HFAsk:TYPHOON", { agent: longAgent, callsign: CS });
  assert.ok(today.includes("…TX CUT"));
  for (const out of [null, "Go to Palo school.", "x".repeat(300) + " 3 1 06 00 3"]) {
    assert.equal(await handle("HFAsk:TYPHOON", { agent: longAgent, callsign: CS, adaption: client(() => out).ai }), today);
  }
});

test("squeeze: a reply that already fits makes no model call", async () => {
  const { ai, calls } = client(() => "unused");
  await handle("HFAsk:X", { agent: async () => "SHORT 5", callsign: CS, adaption: ai });
  assert.equal(calls.length, 0);
});

// ---- Feature 3: free text to a template ----

test("suggest: free text gets a ghost line whose KEY is the model's line, when it passes the checks", async () => {
  const text = "hey can u tell my sister at ana.r@example.com that we are safe at the shelter";
  const line = "EMAIL:ana.r@example.com:Safe at shelter:We are safe at the shelter";
  const r = await handle(text, { agent: echoAgent, callsign: CS, adaption: client(() => line).ai });
  assert.equal(r, `ERR:NO TEMPLATE KEY:${line} ${CS}`);
  assert.ok(parse(r.slice(r.indexOf("KEY:") + 4, -(CS.length + 1))).ok);
});

test("suggest: a bad or missing suggestion leaves today's ghost line", async () => {
  const text = "tell my sister at ana.r@example.com we are safe";
  const today = await handle(text, { agent: echoAgent, callsign: CS });
  for (const out of [null, "NONE", "EMAIL:eve@evil.org:Safe:We are safe", "garbage"]) {
    assert.equal(await handle(text, { agent: echoAgent, callsign: CS, adaption: client(() => out).ai }), today);
  }
});

test("suggest: mechanical slips keep their own repair and make no model call", async () => {
  const { ai, calls } = client(() => "WX:00000");
  assert.equal(await handle("wx:97035", { agent: echoAgent, callsign: CS, adaption: ai }), await handle("wx:97035", { agent: echoAgent, callsign: CS }));
  assert.equal(await handle("WX:9703", { agent: echoAgent, callsign: CS, adaption: ai }), await handle("WX:9703", { agent: echoAgent, callsign: CS }));
  assert.equal(calls.length, 0);
});

test("suggest: a suggestion too long for the ghost reply is dropped", async () => {
  const text = "tell ana.r@example.com " + "hello ".repeat(10);
  const long = `EMAIL:ana.r@example.com:S:${"B".repeat(300)}`;
  const today = await handle(text, { agent: echoAgent, callsign: CS });
  assert.equal(await handle(text, { agent: echoAgent, callsign: CS, adaption: client(() => long).ai }), today);
});

// ---- Feature 5: claim check on rewritten HFAsk answers ----

const SOURCE = "Shelters open at Palo school. Bring 3 days of water. Waves reach 3 m by 06:00. Use Route 1 and avoid the coast road past the harbor " +
  "because the bridge there may flood when the tide is high and the wind is strong enough to throw spray across the deck of the old bridge.";
const hit = async () => ({ answer: SOURCE, url: "https://www.ready.gov/hurricanes" });
const REWRITE = "Shelter: Palo school. Bring 3 days water. Waves 3 m by 06:00. Use Route 1.";

function hfask(say: (c: Call) => string | null) {
  const { ai, calls } = client(say);
  return { calls, run: () => hfaskAgent(hit, { callsign: CS, adaption: ai })({ ok: true, template: "HFAsk", question: "q" }, "") };
}

test("claims: a rewrite with no flagged claim is used", async () => {
  const { run, calls } = hfask((c) => (c.model === MODELS.claims && c.system.startsWith("You check") ? "[]" : REWRITE));
  const r = (await run())!;
  assert.ok(r.includes("PALO SCHOOL") && r.includes("ROUTE 1"), r);
  assert.ok(!r.includes("TX CUT") && r.endsWith(" SRC:ready.gov/hurricanes"));
  assert.equal(calls.length, 2);
});

test("claims: a rewrite with a flagged claim is dropped for the source's first sentence", async () => {
  const { run } = hfask((c) => (c.system.startsWith("You check") ? '["boats leave at 7"]' : REWRITE));
  const r = (await run())!;
  assert.ok(r.includes("PALO SCHOOL") && !r.includes("ROUTE 1"), r);
  assert.ok(byteLength(r + " " + CS) <= budgetFor("hf300"));
});

test("claims: when the check cannot run, today's cut is kept and the rewrite is not used", async () => {
  const today = (await hfaskAgent(hit, { callsign: CS })({ ok: true, template: "HFAsk", question: "q" }, ""))!;
  const { run } = hfask((c) => (c.system.startsWith("You check") ? null : REWRITE));
  assert.equal(await run(), today);
});

// ---- Properties ----

const WORD = fc.constantFrom("rain", "wind", "cloudy", "north", "ulan", "hangin", "shelter", "road", "mph", "NE", "angin", "hujan");
const NUM = fc.integer({ min: 0, max: 99999 }).map(String);
const sourceArb = fc.array(fc.oneof(WORD, NUM), { minLength: 1, maxLength: 20 }).map((t) => t.join(" "));
const noise = fc.oneof(fc.string(), fc.string({ unit: "binary" }), WORD, NUM);

// Model outputs that range from a faithful rewrite to garbage: each token of the source kept, dropped, swapped or extended.
const rewriteOf = (src: string) =>
  fc.array(fc.tuple(fc.constantFrom("keep", "keep", "keep", "drop", "swap"), noise), { maxLength: 30 }).map((ops) => {
    const toks = src.split(" ");
    return toks.flatMap((t, i) => {
      const [op, n] = ops[i % Math.max(ops.length, 1)] ?? ["keep", ""];
      return op === "keep" ? [t] : op === "drop" ? [] : [n];
    }).join(" ");
  });

test("P15: a translation that passes the check keeps every digit run, fits and is signed once", async () => {
  let accepted = 0;
  await fc.assert(
    fc.asyncProperty(
      sourceArb.chain((src) => rewriteOf(`${src} ${CS}`).map((out) => ({ source: `${src} ${CS}`, out }))),
      fc.constantFrom(...(Object.keys(LANGS) as Lang[])), fc.integer({ min: 20, max: 256 }), fc.boolean(),
      async ({ source, out }, lang, max, sign) => {
      const { ai } = client(() => (sign ? out : out.replace(/ ?K1ABC$/, "")));
      const got = await ai.translate(source, lang, CS, max);
      if (got === null) return;
      accepted++;
      assert.ok(keepsNumbers(source, got));
      assert.ok(byteLength(got) <= max);
      assert.ok(got.endsWith(CS) && !got.slice(0, -CS.length).trimEnd().endsWith(CS));
    }),
    { numRuns: 300 },
  );
  assert.ok(accepted > 0, "the property never saw an accepted translation");
});

test("P16: a squeezed text that passes the check fits and keeps every digit run", async () => {
  let accepted = 0;
  await fc.assert(
    fc.asyncProperty(sourceArb.chain((src) => rewriteOf(src).map((out) => ({ src, out }))), fc.integer({ min: 5, max: 200 }), async ({ src, out }, max) => {
      const got = await client(() => out).ai.squeeze(src, max);
      if (got === null) return;
      accepted++;
      assert.ok(keepsNumbers(src, got));
      assert.ok(byteLength(got) <= max);
    }),
    { numRuns: 300 },
  );
  assert.ok(accepted > 0);
});

const LINE = fc.oneof(
  NUM.map((n) => `WX:${n.padStart(5, "0")}`),
  fc.constantFrom("POS:W1AW", "MSG:W1AW:HELLO", "EMAIL:a@b.org:S:B", "HFAsk:WHERE IS SHELTER", "NONE", "WX:1234"),
  fc.string(),
);

test("P17: a suggestion that passes the check always parses and invents no number", async () => {
  let accepted = 0;
  await fc.assert(
    fc.asyncProperty(LINE, fc.constantFrom("tell W1AW we are safe", "weather for 97035 and a@b.org", "where is shelter 12"), async (out, text) => {
      const got = await client(() => out).ai.suggest(text, 160);
      if (got === null) return;
      accepted++;
      assert.ok(parse(got).ok);
      assert.ok(byteLength(got) <= 160);
      for (const run of got.match(/\d+/g) ?? []) assert.ok((text.match(/\d+/g) ?? []).includes(run));
    }),
    { numRuns: 300 },
  );
  assert.ok(accepted > 0);
});

const VALID = fc.oneof(
  NUM.map((n) => `WX:${n.padStart(5, "0")}`),
  fc.constantFrom("POS:W1AW", "MSG:W1AW:HELLO", "EMAIL:a@b.org:S:B", "HFAsk:WHERE IS SHELTER"),
);

test("P18: LANG with a supported code round-trips; any other code never selects a language", () => {
  fc.assert(
    fc.property(VALID, fc.constantFrom(...Object.keys(LANGS)), (line, code) => {
      assert.deepEqual(splitLang(`${line} LANG:${code}`), { ok: true, line, lang: code });
    }),
  );
  fc.assert(
    fc.property(VALID, fc.stringMatching(/^[A-Za-z0-9]{0,4}$/), (line, code) => {
      fc.pre(!(code in LANGS));
      const s = splitLang(`${line} LANG:${code}`);
      assert.ok(s.ok === false || s.lang === null);
      if (!s.ok) {
        const key = s.ghost.match(/KEY:(.*)$/)![1];
        const again = splitLang(key);
        assert.ok(again.ok && parse(again.line).ok, s.ghost);
      }
    }),
  );
});

test("P19: every failed model call gives exactly the model-free reply, for any line", async () => {
  const dead = [
    () => null,
    () => new Response("x", { status: 503 }),
    () => "garbage with no number and no callsign",
    () => "",
  ];
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.string(), VALID, VALID.map((l) => `${l} LANG:TL`)), fc.constantFrom(echoAgent, longAgent), fc.constantFrom(...dead), async (line, agent, say) => {
      const want = await handle(line, { agent, callsign: CS });
      const got = await handle(line, { agent, callsign: CS, adaption: client(say).ai });
      assert.equal(got, want);
    }),
    { numRuns: 200 },
  );
});

test("P20: a reply with a model step is one line within budget, signed with the callsign, for any model output", async () => {
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.string(), VALID, VALID.map((l) => `${l} LANG:ID`)), fc.constantFrom(echoAgent, longAgent), fc.string(), async (line, agent, out) => {
      const r = await handle(line, { agent, callsign: CS, adaption: client(() => out).ai });
      assert.ok(byteLength(r) <= budgetFor("hf300"));
      assert.ok(r.endsWith(CS) && !r.includes("\n"));
    }),
    { numRuns: 200 },
  );
});

test("P21: a rewrite with any flagged claim never reaches the reply", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 3 }), async (claims) => {
      const { run } = hfask((c) => (c.system.startsWith("You check") ? JSON.stringify(claims) : REWRITE));
      const r = (await run())!;
      assert.ok(!r.includes("BRING 3 DAYS WATER"), r);
    }),
    { numRuns: 50 },
  );
});

test("the client type is satisfied by a hand-written stub", async () => {
  const fake: Adaption = {
    translate: async () => "ALPHA 97035 K1ABC",
    squeeze: async () => null,
    suggest: async () => null,
    flaggedClaims: async () => null,
  };
  assert.equal(await handle("WX:97035 LANG:ES", { agent: async () => "SUN 97035", callsign: CS, adaption: fake }), "ALPHA 97035 K1ABC");
});

// A stub client that counts how many model calls reach it and always rewrites a reply.
function counting() {
  let n = 0;
  const inner: Adaption = {
    translate: async (r) => { n++; return "TRANSLATED " + r; },
    squeeze: async () => { n++; return null; },
    suggest: async () => { n++; return null; },
    flaggedClaims: async () => { n++; return []; },
  };
  return { inner, calls: () => n };
}
const agentWX: Agent = async () => "WX 97035 SUNNY 61F";

test("quota: the per-IP cap refuses the sixth request from one IP and leaves other IPs alone", () => {
  const q = createQuota({ perIp: 5, global: 100 });
  for (let i = 0; i < 5; i++) assert.equal(q.take("1.1.1.1"), true);
  assert.equal(q.take("1.1.1.1"), false);
  assert.equal(q.take("2.2.2.2"), true);
});

test("quota: the global cap refuses every IP once it is spent, and the window frees it again", () => {
  let t = 0;
  const q = createQuota({ perIp: 10, global: 3, now: () => t });
  assert.equal(q.take("a"), true);
  assert.equal(q.take("b"), true);
  assert.equal(q.take("c"), true);
  assert.equal(q.take("d"), false);
  t = 3_600_001;
  assert.equal(q.take("d"), true);
});

test("quotaFromEnv reads the env names and falls back to 3 per IP, 30 per hour and 100 per day", () => {
  const dflt = quotaFromEnv({});
  for (let i = 0; i < 3; i++) assert.equal(dflt.take("x"), true);
  assert.equal(dflt.take("x"), false);
  const wide = quotaFromEnv({ QSOLINK_ADAPTION_PER_IP_HOUR: "1000", QSOLINK_ADAPTION_GLOBAL_HOUR: "1000" });
  for (let i = 0; i < 100; i++) assert.equal(wide.take(`ip${i}`), true);
  assert.equal(wide.take("late"), false);
  const tight = quotaFromEnv({ QSOLINK_ADAPTION_PER_IP_HOUR: "1", QSOLINK_ADAPTION_GLOBAL_HOUR: "2" });
  assert.equal(tight.take("a"), true);
  assert.equal(tight.take("a"), false);
  assert.equal(tight.take("b"), true);
  assert.equal(tight.take("c"), false);
});

test("quota: the daily cap holds across hourly windows and frees after 24 hours", () => {
  let t = 0;
  const q = createQuota({ perIp: 10, global: 10, daily: 4, now: () => t });
  for (let i = 0; i < 2; i++) assert.equal(q.take("a"), true);
  t = 3_600_001;
  for (let i = 0; i < 2; i++) assert.equal(q.take("b"), true);
  assert.equal(q.take("c"), false);
  t = 24 * 3_600_000 + 1;
  assert.equal(q.take("c"), true);
});

test("quota: a cap of 0 refuses every request", () => {
  const q = quotaFromEnv({ QSOLINK_ADAPTION_GLOBAL_HOUR: "0" });
  assert.equal(q.take("a"), false);
});

test("adaptionFromEnv refuses an empty key even with QSOLINK_ADAPTION=1", () => {
  assert.equal(adaptionFromEnv({ ADAPTION_API_KEY: "", QSOLINK_ADAPTION: "1" }), null);
});

test("a capped LANG line gets exactly the model-free reply and makes no model call", async () => {
  const { inner, calls } = counting();
  const quota = createQuota({ perIp: 1, global: 10 });
  const free = await handle("WX:97035 LANG:TL", { agent: agentWX, callsign: CS });
  const first = limitAdaption(inner, quota, "9.9.9.9");
  const live = await handle("WX:97035 LANG:TL", { agent: agentWX, callsign: CS, adaption: first.adaption });
  assert.match(live, /^TRANSLATED/);
  assert.equal(first.use(), "used");
  const callsAfterFirst = calls();
  const second = limitAdaption(inner, quota, "9.9.9.9");
  const capped = await handle("WX:97035 LANG:TL", { agent: agentWX, callsign: CS, adaption: second.adaption });
  assert.equal(capped, free);
  assert.equal(second.use(), "capped");
  assert.equal(calls(), callsAfterFirst);
});

test("a request that never reaches a model step does not use quota or report a state", async () => {
  const { inner } = counting();
  const quota = createQuota({ perIp: 1, global: 1 });
  const g = limitAdaption(inner, quota, "7.7.7.7");
  await handle("WX:97035", { agent: agentWX, callsign: CS, adaption: g.adaption });
  assert.equal(g.use(), null);
  assert.equal(quota.take("7.7.7.7"), true);
});

// ---- QSOLINK_SQUEEZE_MODEL ----

test("squeeze model: default is glm-5.3-flash, the gemma alias and a raw id are honoured, other steps keep their models", async () => {
  const { squeezeModelFrom } = await import("../src/adaption.ts");
  assert.equal(squeezeModelFrom({}), MODELS.squeeze);
  assert.equal(squeezeModelFrom({ QSOLINK_SQUEEZE_MODEL: " " }), MODELS.squeeze);
  assert.equal(squeezeModelFrom({ QSOLINK_SQUEEZE_MODEL: "gemma" }), "gemma-4-31b-it");
  assert.equal(squeezeModelFrom({ QSOLINK_SQUEEZE_MODEL: "qwen3.5-397b" }), "qwen3.5-397b");
  const models: string[] = [];
  const f = (async (_u: string, init: { body: string }) => {
    models.push(JSON.parse(init.body).model);
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "Go 3" } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const ai = adaptionFromEnv({ ADAPTION_API_KEY: "k", QSOLINK_ADAPTION: "1", QSOLINK_SQUEEZE_MODEL: "gemma" }, f)!;
  await ai.squeeze("Go to school 3", 100);
  await ai.suggest("weather", 100);
  assert.deepEqual(models, ["gemma-4-31b-it", MODELS.suggest]);
});
