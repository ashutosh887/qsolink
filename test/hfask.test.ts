// Tests for the HFAsk agent and its static search table.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hfaskAgent, staticSearch } from "../src/hfask.ts";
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
