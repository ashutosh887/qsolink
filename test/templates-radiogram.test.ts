// Tests for the PRI: and FMT:ICS213 modifiers on MSG and EMAIL lines: parser, ghost lines, receipts, budget.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { parse, renderRadiogram, PRECEDENCES, FORMATS, type Parsed } from "../src/templates.ts";
import { handle, type Agent } from "../src/gateway.ts";
import { deliverEmail, deliverMessage } from "../src/deliver.ts";
import { BUDGETS, byteLength, type Mode } from "../src/budget.ts";

const CS = "N0CALL";
const keyOf = (ghost: string) => ghost.slice(ghost.indexOf(" KEY:") + 5);
const agent: Agent = async (req: Parsed) => {
  if (req.template === "MSG") return deliverMessage(req.callsign, req.text, {}, req);
  if (req.template === "EMAIL") return deliverEmail(req.to, req.subject, req.body, {}, req);
  return "OK";
};

const call = fc.constantFrom("W1AW", "K7ABC", "N4HUR", "KJ4XYZ");
const words = fc.array(fc.stringMatching(/^[A-Z0-9]{1,8}$/), { minLength: 1, maxLength: 6 }).map((a) => a.join(" "));
const prec = fc.constantFrom(...PRECEDENCES);
// A valid MSG or EMAIL line plus its modifiers, in either order.
const modLine = fc
  .record({ c: call, t: words, s: words, p: prec, email: fc.boolean(), order: fc.boolean(), withP: fc.boolean(), withF: fc.boolean() })
  .map((r) => {
    const base = r.email ? `EMAIL:a@b.org:${r.s}:${r.t}` : `MSG:${r.c}:${r.t}`;
    const mods = [r.withP ? `PRI:${r.p}` : "", r.withF ? "FMT:ICS213" : ""].filter(Boolean);
    if (r.order) mods.reverse();
    return { r, base, line: [base, ...mods].join(" ") };
  });

test("the four ARRL precedences and the ICS213 format are the only values", () => {
  assert.deepEqual([...PRECEDENCES], ["EMERGENCY", "PRIORITY", "WELFARE", "ROUTINE"]);
  assert.deepEqual([...FORMATS], ["ICS213"]);
});

test("a MSG and an EMAIL carry precedence and format", () => {
  assert.deepEqual(parse("MSG:W1AW:SHELTER FULL PRI:EMERGENCY FMT:ICS213"), {
    ok: true, template: "MSG", callsign: "W1AW", text: "SHELTER FULL", precedence: "EMERGENCY", format: "ICS213",
  });
  assert.deepEqual(parse("EMAIL:a@b.org:S:B FMT:ICS213 PRI:WELFARE"), {
    ok: true, template: "EMAIL", to: "a@b.org", subject: "S", body: "B", precedence: "WELFARE", format: "ICS213",
  });
  assert.deepEqual(parse("MSG:W1AW:HI"), { ok: true, template: "MSG", callsign: "W1AW", text: "HI" });
});

test("bad modifiers name the corrected line", () => {
  const cases: [string, string][] = [
    ["MSG:W1AW:HI PRI:URGENT", "ERR:BAD PRI EMERGENCY PRIORITY WELFARE ROUTINE KEY:MSG:W1AW:HI"],
    ["MSG:W1AW:HI PRI:emergency", "ERR:CASE KEY:MSG:W1AW:HI PRI:EMERGENCY"],
    ["MSG:W1AW:HI pri:ROUTINE FMT:ICS213", "ERR:CASE KEY:MSG:W1AW:HI PRI:ROUTINE FMT:ICS213"],
    ["MSG:W1AW:HI FMT:ICS-213 PRI:ROUTINE", "ERR:BAD FMT ICS213 KEY:MSG:W1AW:HI PRI:ROUTINE"],
    ["MSG:W1AW:HI PRI:ROUTINE PRI:WELFARE", "ERR:DUPLICATE PRI KEY:MSG:W1AW:HI PRI:ROUTINE"],
    ["WX:97035 PRI:ROUTINE", "ERR:MODIFIER ONLY MSG EMAIL KEY:WX:97035"],
    ["msg:W1AW:HI PRI:EMERGENCY", "ERR:CASE KEY:MSG:W1AW:HI PRI:EMERGENCY"],
  ];
  for (const [line, ghost] of cases) {
    const r = parse(line);
    assert.ok(!r.ok && r.ghost === ghost, `${line} -> ${!r.ok && r.ghost}`);
    assert.ok(parse(keyOf(ghost)).ok, ghost);
  }
});

test("receipts and stored text carry number, precedence and ICS213 fields", () => {
  const dir = mkdtempSync(join(tmpdir(), "qsolink-rg-"));
  const env = { QSOLINK_MAILBOX: join(dir, "m.jsonl"), QSOLINK_CALLSIGN: "K0ABC" };
  const rg = { precedence: "EMERGENCY", format: "ICS213" } as const;
  assert.equal(deliverMessage("N4HUR", "SHELTER FULL", env, rg), "STORED MSG M1 FOR N4HUR ICS213 NR1 EMERGENCY");
  assert.equal(deliverMessage("N4HUR", "AGAIN", env, { precedence: "WELFARE" }), "STORED MSG M2 FOR N4HUR NR2 WELFARE");
  const [a, b] = readFileSync(env.QSOLINK_MAILBOX, "utf8").trim().split("\n").map((l) => JSON.parse(l).text as string);
  assert.match(a, /^ICS213 NR1 EMERGENCY TO:N4HUR FM:\S+ DT:\d{6}Z MSG:SHELTER FULL$/);
  assert.equal(b, "WELFARE AGAIN");
  assert.equal(deliverMessage("N4HUR", "PLAIN", {}), "QUEUED MSG TO N4HUR");
});

test("renderRadiogram without a format changes nothing", () => {
  assert.equal(renderRadiogram({ to: "X", from: "Y", text: "T" }), "T");
});

test("P22: a valid modifier line parses to its fields and replies within every budget", async () => {
  await fc.assert(
    fc.asyncProperty(modLine, fc.constantFrom(...(Object.keys(BUDGETS) as Mode[])), async ({ r, base, line }, mode) => {
      const p = parse(line);
      assert.ok(p.ok, line);
      if (p.ok && (p.template === "MSG" || p.template === "EMAIL")) {
        assert.equal(p.precedence, r.withP ? r.p : undefined);
        assert.equal(p.format, r.withF ? "ICS213" : undefined);
      }
      assert.ok(parse(base).ok);
      const reply = await handle(line, { agent, callsign: CS, mode });
      assert.ok(byteLength(reply) <= BUDGETS[mode], reply);
      assert.ok(reply.endsWith(` ${CS}`));
      assert.ok(!reply.includes("\n"));
    }),
    { numRuns: 200 },
  );
});

test("P23: a bad modifier yields exactly one ghost line whose KEY is a valid MSG or EMAIL line", async () => {
  const badPri = fc.constantFrom("URGENT", "FLASH", "R", "ROUTIN", "X1", "emergency", "Welfare");
  const badFmt = fc.constantFrom("ICS-213", "213", "ICS214", "ics213");
  await fc.assert(
    fc.asyncProperty(modLine, badPri, badFmt, fc.boolean(), async ({ base }, p, f, usePri) => {
      const line = usePri ? `${base} PRI:${p}` : `${base} FMT:${f}`;
      const reply = await handle(line, { agent, callsign: CS });
      assert.ok(!reply.includes("\n"));
      assert.ok(reply.startsWith("ERR:"), reply);
      assert.ok(reply.endsWith(` ${CS}`));
      const key = keyOf(reply.slice(0, -CS.length - 1));
      const parsed = parse(key);
      assert.ok(parsed.ok, reply);
      if (parsed.ok) assert.ok(parsed.template === "MSG" || parsed.template === "EMAIL");
    }),
    { numRuns: 200 },
  );
});

test("P24: any line with a modifier token still gets one signed ghost or reply within budget", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string({ maxLength: 120 }), fc.constantFrom("PRI:", "FMT:", "pri:", "fmt:"), fc.string({ maxLength: 12 }), async (head, label, value) => {
      const reply = await handle(`${head} ${label}${value}`, { agent, callsign: CS });
      assert.ok(byteLength(reply) <= BUDGETS.hf300);
      assert.ok(reply.endsWith(` ${CS}`));
      assert.ok(!reply.includes("\n"));
    }),
    { numRuns: 300 },
  );
});
