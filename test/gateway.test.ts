// Tests for the gateway: one reply per line, within budget, ending with the callsign.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handle, finalize, type Agent } from "../src/gateway.ts";
import { byteLength, budgetFor, BUDGETS, type Mode } from "../src/budget.ts";
import { parse } from "../src/templates.ts";

const CS = "K1ABC";
const long: Agent = async () => "RAIN ".repeat(200);
const echo: Agent = async (_r, line) => `OK ${line}`;
const none: Agent = async () => null;
const boom: Agent = async () => { throw new Error("down"); };

const validLine = fc.oneof(
  fc.integer({ min: 0, max: 99999 }).map((n) => `WX:${String(n).padStart(5, "0")}`),
  fc.constantFrom("POS:W1AW", "POS:K7ABC", "MSG:W1AW:HELLO", "EMAIL:a@b.org:S:B", "HFAsk:WHERE IS SHELTER"),
);

test("P1/P2/P4: any string yields one reply within budget ending with the callsign", async () => {
  for (const agent of [long, echo, none, boom]) {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "binary" }), async (line) => {
        const r = await handle(line, { agent, callsign: CS });
        assert.ok(byteLength(r) <= budgetFor("hf300"));
        assert.ok(r.endsWith(CS));
        assert.ok(!r.includes("\n"));
      }),
      { numRuns: 300 },
    );
  }
});

test("P3: any malformed line gets exactly one ghost whose KEY line parses", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string(), async (line) => {
      fc.pre(!parse(line).ok);
      const r = await handle(line, { agent: echo, callsign: CS });
      assert.match(r, /^ERR:/);
      const key = r.match(/ KEY:(.*) K1ABC$/)?.[1] ?? "";
      assert.ok(parse(key).ok, r);
    }),
    { numRuns: 300 },
  );
});

test("valid lines reach the agent; agent failure gives ERR:NO SOURCE with the line to retry", async () => {
  await fc.assert(
    fc.asyncProperty(validLine, async (line) => {
      assert.match(await handle(line, { agent: echo, callsign: CS }), /^OK /);
      const r = await handle(line, { agent: none, callsign: CS });
      assert.ok(r.startsWith("ERR:NO SOURCE KEY:" + line));
      assert.equal(await handle(line, { agent: boom, callsign: CS }), r);
    }),
  );
});

test("P5: finalize cuts with the mark and keeps the callsign", () => {
  const r = finalize("x".repeat(1000), CS);
  assert.ok(r.includes("…TX CUT"));
  assert.ok(r.endsWith(" " + CS));
  assert.ok(byteLength(r) <= 256);
});

test("a reply the agent already signed is signed once", async () => {
  const signed: Agent = async () => `STORED MSG M1 FOR W1AW ${CS}`;
  assert.equal(await handle("MSG:W1AW:HI", { agent: signed, callsign: CS }), `STORED MSG M1 FOR W1AW ${CS}`);
});

test("business traffic is refused before the agent is called", async () => {
  let called = false;
  const spy: Agent = async () => { called = true; return "x"; };
  const r = await handle("EMAIL:a@b.org:INVOICE:PAY MY INVOICE", { agent: spy, callsign: CS });
  assert.equal(r, "ERR:PART97:NO BUSINESS TRAFFIC " + CS);
  assert.equal(called, false);
});

test("a smaller band budget is honoured", async () => {
  const tiny = await handle("WX:97035", { agent: long, callsign: CS, mode: "hf300" });
  const big = await handle("WX:97035", { agent: long, callsign: CS, mode: "hf1200" });
  assert.ok(byteLength(big) > byteLength(tiny));
});

const modes = fc.constantFrom(...(Object.keys(BUDGETS) as Mode[]));
const station = fc.stringMatching(/^[A-Z]{1,2}[0-9][A-Z]{1,3}$/);
const business = fc.constantFrom("invoice", "PURCHASE ORDER", "my employer", "for hire", "payroll", "buy now", "sale", "promo");

// Property 11: finalize yields one line within budget that ends with the callsign, for any text, mode and callsign.
test("P11: finalize gives one line within budget ending with the callsign", () => {
  fc.assert(
    fc.property(fc.string({ unit: "binary", maxLength: 3000 }), station, modes, (t, cs, m) => {
      const r = finalize(t, cs, m);
      assert.ok(byteLength(r) <= BUDGETS[m]);
      assert.ok(r.endsWith(` ${cs}`));
      assert.ok(!/[\r\n]/.test(r));
    }),
    { numRuns: 1000 },
  );
});

// Property 12: any request carrying business wording is refused without calling the agent.
test("P12: business traffic in any field is refused with the callsign and never reaches the agent", async () => {
  await fc.assert(
    fc.asyncProperty(
      business,
      fc.constantFrom("MSG:W1AW:", "EMAIL:a@b.org:S:", "HFAsk:"),
      fc.stringMatching(/^[A-Z ]{0,20}$/),
      fc.stringMatching(/^[A-Z ]{0,20}$/),
      station,
      async (word, head, pre, post, cs) => {
        let called = false;
        const spy: Agent = async () => { called = true; return "x"; };
        const r = await handle(`${head}X${pre} ${word} ${post}X`, { agent: spy, callsign: cs });
        assert.equal(r, `ERR:PART97:NO BUSINESS TRAFFIC ${cs}`);
        assert.equal(called, false);
      },
    ),
    { numRuns: 500 },
  );
});

// Property 13: if the agent's text is business traffic, the gateway replaces it with the refusal.
test("P13: a business reply from the agent never goes out", async () => {
  await fc.assert(
    fc.asyncProperty(validLine, business, fc.stringMatching(/^[A-Z ]{0,40}$/), modes, async (line, word, tail, m) => {
      const r = await handle(line, { agent: async () => `${word} ${tail}`, callsign: CS, mode: m });
      assert.equal(r, `ERR:PART97:NO BUSINESS TRAFFIC ${CS}`);
    }),
    { numRuns: 300 },
  );
});

// Property 14: every gateway reply, in every mode, is one line within that mode's budget ending with the callsign.
test("P14: for any line, mode and agent output, the reply is one line within budget ending with the callsign", async () => {
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.string(), validLine), fc.string({ unit: "binary", maxLength: 6000 }), modes, station, async (line, out, m, cs) => {
      const r = await handle(line, { agent: async () => out, callsign: cs, mode: m });
      assert.ok(byteLength(r) <= BUDGETS[m]);
      assert.ok(r.endsWith(` ${cs}`));
      assert.ok(!/[\r\n]/.test(r));
    }),
    { numRuns: 500 },
  );
});

test("a source that answers NO SOURCE gives a ghost line naming the line to retry", async () => {
  const r = await handle("POS:W1AW", { agent: async () => "NO SOURCE: APRS key not set", callsign: "K1ABC" });
  assert.equal(r, "ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC");
});

// Decisions: the ordered checks come from the same code paths that decide the reply.
import { handleDetailed, budgetDecision, part97Decision } from "../src/gateway.ts";

test("decisions list template, budget and part97 in order for a good line", async () => {
  const r = await handleDetailed("WX:97035", { agent: async () => "SUNNY 60F", callsign: "K1ABC" });
  assert.deepEqual(r.decisions.map((d) => d.check), ["template", "budget", "part97"]);
  assert.ok(r.decisions.every((d) => d.decision === "allow"));
  assert.equal(r.decisions[1].bytes, byteLength(r.reply));
  assert.equal(r.decisions[1].budget, 256);
  assert.equal(r.decisions[2].reason, "signed K1ABC");
});

test("a bad line blocks at template and still reports the ghost reply's budget", async () => {
  const r = await handleDetailed("MSG N4HUR:BRIDGE OUT", { agent: async () => "x", callsign: "K1ABC" });
  assert.equal(r.decisions[0].decision, "block");
  assert.equal(r.decisions[0].reason, "separator");
  assert.equal(r.decisions[1].decision, "allow");
});

test("business traffic blocks at part97", async () => {
  const r = await handleDetailed("MSG:W1AW:INVOICE DUE", { agent: async () => "x", callsign: "K1ABC" });
  assert.equal(r.reply, "ERR:PART97:NO BUSINESS TRAFFIC K1ABC");
  assert.deepEqual(r.decisions.find((d) => d.check === "part97"), { check: "part97", decision: "block", reason: "NO BUSINESS TRAFFIC" });
});

test("handle returns the same reply as handleDetailed", async () => {
  const opts = { agent: async () => "SUNNY", callsign: "K1ABC" };
  assert.equal(await handle("WX:97035", opts), (await handleDetailed("WX:97035", opts)).reply);
});

test("property: budget decision never allows when bytes exceed the budget", () => {
  fc.assert(fc.property(fc.string({ maxLength: 3000 }), fc.constantFrom<Mode>("hf300", "hf1200", "vara"), (text, mode) => {
    const d = budgetDecision(text, mode);
    assert.equal(d.bytes, byteLength(text));
    assert.equal(d.decision === "allow", byteLength(text) <= budgetFor(mode));
  }));
});

test("property: every reply from handleDetailed has three checks and no allow over budget", async () => {
  await fc.assert(fc.asyncProperty(fc.string({ maxLength: 200 }), fc.string({ maxLength: 600 }), async (line, answer) => {
    const r = await handleDetailed(line, { agent: async () => answer || null, callsign: "K1ABC" });
    assert.deepEqual(r.decisions.map((d) => d.check), ["template", "budget", "part97"]);
    const b = r.decisions[1];
    assert.equal(b.decision, byteLength(r.reply) <= budgetFor() ? "allow" : "block");
    assert.equal(b.bytes, byteLength(r.reply));
    assert.equal(r.decisions[2].decision, part97Decision(r.reply, "K1ABC").decision === "allow" ? "allow" : r.decisions[2].decision);
  }), { numRuns: 200 });
});
