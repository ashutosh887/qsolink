// Red-team tests for the gateway: budget edges, callsign shapes, Part 97 refusals, hostile agent output.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handle, handleDetailed, finalize, type Agent } from "../src/gateway.ts";
import { byteLength, budgetFor, BUDGETS, fitToBudget, CUT_MARK, type Mode } from "../src/budget.ts";
import { isBusiness } from "../src/part97.ts";

const MODES = Object.keys(BUDGETS) as Mode[];
const CALLSIGNS = ["K1ABC", "K1ABC/P", "W1AW/MM", "VE3ABC/QRP1", "N0CALL", "4X1AB"];
const say = (t: string): Agent => async () => t;

test("finalize: every reply is exactly within budget and ends with the callsign, at budget -1, 0, +1", () => {
  for (const mode of MODES) for (const cs of CALLSIGNS) {
    const room = budgetFor(mode) - byteLength(` ${cs}`);
    for (const d of [-2, -1, 0, 1, 2]) {
      const r = finalize("A".repeat(room + d), cs, mode);
      assert.ok(byteLength(r) <= budgetFor(mode), `${mode} ${cs} ${d}`);
      assert.ok(r.endsWith(` ${cs}`));
      if (d <= 0) assert.equal(r, `${"A".repeat(room + d)} ${cs}`, "a reply that fits is not cut");
      else assert.ok(r.includes(CUT_MARK));
    }
  }
});

test("finalize with multi-byte text at the cut never splits a character", () => {
  fc.assert(
    fc.property(fc.string({ unit: "grapheme", minLength: 0, maxLength: 400 }), fc.constantFrom(...CALLSIGNS), fc.constantFrom(...MODES), (t, cs, mode) => {
      const r = finalize(t, cs, mode);
      assert.ok(byteLength(r) <= budgetFor(mode));
      assert.ok(r.endsWith(cs));
      assert.ok(!r.includes("\uFFFD") || t.includes("\uFFFD"));
      assert.equal(r, new TextDecoder().decode(new TextEncoder().encode(r)));
    }),
    { numRuns: 500 },
  );
  const emoji = "\u{1F4E1}".repeat(100); // 4 bytes each
  assert.ok(byteLength(fitToBudget(emoji, "hf300")) <= 256);
});

test("any line and any agent text: one reply, in budget, signed, no newline, never throws", async () => {
  const agents: Agent[] = [
    say("OK"), say("X".repeat(10_000)), say("\u202Eevil\u202C\r\nINJECT"), say("\u{1F4E1}".repeat(500)),
    async () => { throw new Error("x"); }, async () => null, async () => "", async () => undefined as unknown as string,
  ];
  for (const agent of agents) for (const cs of CALLSIGNS) {
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string({ unit: "binary" }), fc.constantFrom("WX:97035", "POS:W1AW", "MSG:W1AW:HI", "EMAIL:a@b.org:S:B", "HFAsk:WHY")), fc.constantFrom(...MODES), async (line, mode) => {
        const r = await handle(line, { agent, callsign: cs, mode });
        assert.ok(byteLength(r) <= budgetFor(mode));
        assert.ok(r.endsWith(cs));
        assert.ok(!/[\r\n]/.test(r), JSON.stringify(r)); // NUL is covered in fuzz-known-bugs
      }),
      { numRuns: 60 },
    );
  }
});

test("a reply of exactly budget-bytes from the agent keeps its text; one more byte is cut and still signed", async () => {
  const cs = "K1ABC/P";
  const room = 256 - byteLength(` ${cs}`);
  const exact = await handle("WX:97035", { agent: say("B".repeat(room)), callsign: cs });
  assert.equal(exact, `${"B".repeat(room)} ${cs}`);
  const over = await handle("WX:97035", { agent: say("B".repeat(room + 1)), callsign: cs });
  assert.ok(over.includes(CUT_MARK) && over.endsWith(cs) && byteLength(over) <= 256);
});

test("an agent that already signed is not signed twice", async () => {
  const r = await handle("WX:97035", { agent: say("SUNNY K1ABC/P"), callsign: "K1ABC/P" });
  assert.equal(r, "SUNNY K1ABC/P");
});

test("Part 97: business wording in the request is refused and the refusal is signed", async () => {
  for (const text of ["SEND INVOICE FOR 40 UNITS", "my employer needs this", "BUY NOW 50% off", "payroll is late", "for hire", "PROMO code", "on behalf of the company"]) {
    for (const line of [`MSG:W1AW:${text}`, `EMAIL:a@b.org:S:${text}`, `HFAsk:${text}`, `EMAIL:a@b.org:${text}:B`]) {
      const h = await handleDetailed(line, { agent: say("DELIVERED"), callsign: "K1ABC" });
      assert.equal(h.reply, "ERR:PART97:NO BUSINESS TRAFFIC K1ABC", line);
      assert.ok(h.decisions.some((d) => d.check === "part97" && d.decision === "block"));
    }
  }
});

test("Part 97: business wording in the agent's reply is blocked, not sent", async () => {
  const h = await handleDetailed("HFAsk:WHAT", { agent: say("Please pay this invoice"), callsign: "K1ABC" });
  assert.equal(h.reply, "ERR:PART97:NO BUSINESS TRAFFIC K1ABC");
});

test("Part 97: case and spacing variants of business words are caught", () => {
  for (const s of ["INVOICE", "Invoice", "iNvOiCe", "buy   now".replace(/ +/, " "), "Purchase Order", "FOR HIRE", "My Boss"]) {
    assert.equal(isBusiness(`x ${s} y`), true, s);
  }
  // Words that merely contain a business word are not refused.
  for (const s of ["invoices", "salesman", "resale", "promotional"]) assert.equal(isBusiness(s), false, s);
});

test("Part 97: cheap evasions of business words are refused", () => {
  const evasions = [
    "inv\u200Boice", "inv\u00ADoice", "1nvoice", "inv0ice", "i.n.v.o.i.c.e", "i n v o i c e", "i-n-v-o-i-c-e", "\u0456nvoice",
    "\uFF49\uFF4E\uFF56\uFF4F\uFF49\uFF43\uFF45", "\u202Einvoice", "5ale", "$ale", "inv\u00F3ice", "b.u.y n.o.w", "buy\u200Bnow",
    "f0r h1re", "pay\u200Broll", "my 3mployer", "promo\u200D", "pur\u0441hase order",
  ];
  for (const s of evasions) assert.equal(isBusiness(`please see ${s} thanks`), true, `not caught: ${JSON.stringify(s)}`);
  // Encodings that need decoding are still not detected: base64 hides the word.
  assert.equal(isBusiness("aW52b2ljZQ=="), false);
});

test("Part 97: normal text, numbers and callsigns are not refused by the folding", () => {
  const fine = [
    "WX:97035", "POS:W1AW", "MSG:K1ABC/P:ARRIVING 1800Z 5 PEOPLE 3 DOGS", "HFAsk:EVAC ROUTE ZONE 12", "U.S.A. e.g. i.e.",
    "A B C D E F", "ROOM 5 AT 7PM B4 DARK", "I AM OK", "caf\u00E9 r\u00E9sum\u00E9 na\u00EFve", "EMAIL:a@b.org:S4:3 ALIVE 1 MISSING", "$5 for water", "\u0410\u0411\u0412 \u041F\u0440\u0438\u0432\u0435\u0442",
    "4 5 7 0", "N0CALL de W1AW 73", "pay phone is out", "hire car lot is flooded", "now buy", "1st aid at 5th and 3rd",
  ];
  for (const s of fine) assert.equal(isBusiness(s), false, s);
});

test("Part 97: a business word spread out in an operator line gets the refusal", async () => {
  const r = await handle("HFAsk:i.n.v.o.i.c.e status", { agent: async () => "never", callsign: "K1ABC" });
  assert.equal(r, "ERR:PART97:NO BUSINESS TRAFFIC K1ABC");
});

test("a model-free ghost reply for bad lines fits every mode and ends with the callsign", async () => {
  for (const mode of MODES) for (const cs of CALLSIGNS) {
    const r = await handle("EMAIL:" + "x".repeat(1000), { agent: say("no"), callsign: cs, mode });
    assert.ok(r.startsWith("ERR:") && r.endsWith(cs) && byteLength(r) <= budgetFor(mode));
  }
});

test("NO SOURCE echo of a hostile line stays one signed line", async () => {
  const line = "WX:97035\r\nINJECT\u202E\0".padEnd(400, "Z");
  const r = await handle(line, { agent: async () => null, callsign: "K1ABC" });
  assert.ok(r.endsWith("K1ABC") && !/[\r\n\0]/.test(r) && byteLength(r) <= 256);
});
