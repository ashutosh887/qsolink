// Tests for the gateway: one reply per line, within budget, ending with the callsign.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handle, finalize, type Agent } from "../src/gateway.ts";
import { byteLength, budgetFor } from "../src/budget.ts";
import { parse, EXAMPLES } from "../src/templates.ts";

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

test("P3: any malformed line gets exactly one ghost naming a valid template", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string(), async (line) => {
      fc.pre(!parse(line).ok);
      const r = await handle(line, { agent: echo, callsign: CS });
      assert.match(r, /^ERR:/);
      assert.ok(Object.values(EXAMPLES).some((e) => r.includes("KEY:" + e)), r);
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
