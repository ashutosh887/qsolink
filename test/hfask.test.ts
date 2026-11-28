// Tests for the HFAsk agent, its static search table and the live Wikipedia source.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { hfaskAgent, staticSearch, makeLiveSearch, firstAnswer } from "../src/hfask.ts";
import { handle } from "../src/gateway.ts";
import { compress, shortSource } from "../src/compress.ts";
import { byteLength, budgetFor } from "../src/budget.ts";
import { parse } from "../src/templates.ts";

const CS = "K1ABC";

test("returns compressed answer plus SRC", async () => {
  const req = parse("HFAsk:flood");
  assert.ok(req.ok);
  const out = await hfaskAgent(async () => ({ answer: "road closed ahead", url: "https://www.weather.gov/x/" }))(req, "HFAsk:flood");
  assert.equal(out, `${compress("road closed ahead")} SRC:${shortSource("https://www.weather.gov/x/")}`);
  assert.equal(out, "RDCLSD AHEAD SRC:weather.gov/x");
});

test("null when search returns null or template is not HFAsk", async () => {
  const a = hfaskAgent(async () => null);
  const r = parse("HFAsk:nothing");
  assert.ok(r.ok);
  assert.equal(await a(r, ""), null);
  const w = parse("WX:90210");
  assert.ok(w.ok);
  assert.equal(await hfaskAgent(async () => ({ answer: "a", url: "b" }))(w, ""), null);
});

test("staticSearch answers 5 emergency questions and misses others", async () => {
  for (const q of ["tornado", "flood", "drink", "outage", "first aid"]) {
    const r = await staticSearch(q);
    assert.ok(r && r.answer && r.url, q);
  }
  assert.equal(await staticSearch("tax rates"), null);
});

test("long answer through handle() keeps SRC and callsign within budget", async () => {
  const search = async () => ({ answer: "shelter open ".repeat(60), url: "https://www.ready.gov/power-outages" });
  const r = await handle("HFAsk:long", { agent: hfaskAgent(search, { callsign: CS }), callsign: CS });
  assert.ok(byteLength(r) <= budgetFor("hf300"));
  assert.ok(r.endsWith(` SRC:ready.gov/power-outages ${CS}`));
  assert.ok(r.includes("TX CUT"));
});

test("static answers fit through handle()", async () => {
  const r = await handle("HFAsk:tornado", { agent: hfaskAgent(staticSearch, { callsign: CS }), callsign: CS });
  assert.ok(r.endsWith(CS) && r.includes(" SRC:weather.gov"));
});

const wiki = (extract: string, title = "Faraday_cage") => ({
  query: { pages: [{ extract, canonicalurl: `https://en.wikipedia.org/wiki/${title}` }] },
});
const fakeFetch = (body: unknown, status = 200) => {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(String(url));
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
};

test("live hit answers with SRC and callsign within budget", async () => {
  const { f, calls } = fakeFetch(wiki("A Faraday cage (also shield) is an enclosure used to block electromagnetic fields. ".repeat(6)));
  const search = firstAnswer(staticSearch, makeLiveSearch(f));
  const r = await handle("HFAsk:WHAT IS A FARADAY CAGE", { agent: hfaskAgent(search, { callsign: CS }), callsign: CS });
  assert.equal(calls.length, 1);
  assert.ok(byteLength(r) <= budgetFor("hf300"));
  assert.ok(r.endsWith(` SRC:en.wikipedia.org/wiki/Faraday_cage ${CS}`), r);
  assert.ok(!r.includes("also shield"));
});

test("timeout, HTTP error, bad body and disambiguation give no answer", async () => {
  const hang = ((_u: string, init: RequestInit) =>
    new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch;
  assert.equal(await makeLiveSearch(hang, 20)("faraday cage"), null);
  assert.equal(await makeLiveSearch(fakeFetch({}, 503).f)("faraday cage"), null);
  assert.equal(await makeLiveSearch(fakeFetch({ query: {} }).f)("faraday cage"), null);
  assert.equal(await makeLiveSearch(fakeFetch(wiki("Mercury may refer to:", "Mercury")).f)("mercury"), null);
  const r = await handle("HFAsk:faraday cage", { agent: hfaskAgent(makeLiveSearch(fakeFetch({}, 500).f), { callsign: CS }), callsign: CS });
  assert.ok(r.startsWith("ERR:NO SOURCE") && r.endsWith(CS));
});

test("a URL too long to show in full is not used", async () => {
  const title = "A_very_long_article_title_that_cannot_fit_in_the_source_tag";
  assert.equal(await makeLiveSearch(fakeFetch(wiki("Some text.", title)).f)("x"), null);
});

test("static topic never calls fetch", async () => {
  const { f, calls } = fakeFetch(wiki("unused"));
  const hit = await firstAnswer(staticSearch, makeLiveSearch(f))("tornado warning what to do");
  assert.ok(hit?.url.includes("weather.gov"));
  assert.equal(calls.length, 0);
});

test("live request sends a descriptive User-Agent", async () => {
  let ua = "";
  const f = (async (_u: string, init: RequestInit) => {
    ua = (init.headers as Record<string, string>)["User-Agent"];
    return new Response(JSON.stringify(wiki("Text.")));
  }) as unknown as typeof fetch;
  await makeLiveSearch(f)("faraday cage");
  assert.match(ua, /^qsolink\/\S+ \(https:\/\/github\.com\//);
});

test("property: any summary text gives a reply within budget ending with the callsign", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string({ maxLength: 800 }), async (text) => {
      const search = makeLiveSearch(fakeFetch(wiki(text)).f);
      const r = await handle("HFAsk:anything", { agent: hfaskAgent(search, { callsign: CS }), callsign: CS });
      return byteLength(r) <= budgetFor("hf300") && r.endsWith(` ${CS}`);
    }),
    { numRuns: 200 },
  );
});
