// Red-team tests for the template parser: hostile input must never throw and every failure must name a KEY that parses.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { parse, splitLang, isLang, EXAMPLES, PRECEDENCES } from "../src/templates.ts";

const keyOf = (ghost: string) => ghost.slice(ghost.indexOf(" KEY:") + 5);
const hostile = fc.oneof(
  fc.string({ unit: "binary" }),
  fc.string({ unit: "grapheme" }),
  fc.stringMatching(/^(WX|POS|EMAIL|MSG|HFAsk|wx|msg)[:; ]?[\s\S]{0,40}$/),
  fc.constantFrom("\0", "\u202E", "\u200B", "\r\n", "\u2028", "\uFEFF", "__proto__", "constructor", "toString", "hasOwnProperty")
    .chain((x) => fc.constantFrom("WX:", "POS:", "MSG:W1AW:", "EMAIL:a@b.org:S:", "HFAsk:", "MSG:W1AW:HI PRI:", "MSG:W1AW:HI FMT:", "MSG:W1AW:HI LANG:").map((p) => p + x)),
);

test("parse never throws and a failure carries one ERR line whose KEY parses", () => {
  fc.assert(
    fc.property(hostile, (line) => {
      const r = parse(line);
      if (r.ok) return;
      assert.match(r.ghost, /^ERR:.+ KEY:\S/);
      assert.equal(parse(keyOf(r.ghost)).ok, true, `KEY must parse: ${JSON.stringify(r.ghost)}`);
    }),
    { numRuns: 2000 },
  );
});

test("splitLang never throws on hostile input", () => {
  fc.assert(fc.property(hostile, (line) => { splitLang(line); }), { numRuns: 1000 });
});

test("prototype-style names are not languages, templates or precedences", () => {
  for (const k of ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf"]) {
    assert.equal(isLang(k), false);
    assert.equal(parse(`${k}:x`).ok, false);
    assert.equal(parse(`MSG:W1AW:HI PRI:${k}`).ok, false);
    assert.equal(parse(`MSG:W1AW:HI FMT:${k}`).ok, false);
    assert.equal(parse(`HFAsk:${k}`).ok, true);
  }
  assert.equal(Object.getPrototypeOf(parse("MSG:W1AW:HI PRI:EMERGENCY")), Object.prototype);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test("callsign shapes: portable /P, maritime /MM and suffix length", () => {
  for (const cs of ["W1AW", "K1ABC/P", "W1AW/MM", "W1AW/QRP1", "VE3ABC/M", "4X1AB", "2E0ABC", "9A1A"]) {
    const r = parse(`POS:${cs}`);
    assert.equal(r.ok, true, cs);
  }
  for (const cs of ["W1AW/", "W1AW/LONGER", "W1AW//P", "W1AW/p ", "W1AW\0", "W1AW/\u202EP", "ABC", "1234", "W1AW/P/MM", "", "K1ABC\u200B"]) {
    const r = parse(`POS:${cs}`);
    if (r.ok) assert.fail(`accepted ${JSON.stringify(cs)}`);
    assert.equal(parse(keyOf(r.ghost)).ok, true);
  }
  // lowercase is repaired, not accepted
  const low = parse("POS:k1abc/p");
  assert.equal(low.ok, false);
  assert.match(!low.ok ? low.ghost : "", /KEY:POS:K1ABC\/P$/);
});

test("null bytes and control characters never produce an accepted field", () => {
  for (const line of ["WX:9703\u00005", "WX:97035\0", "POS:W1\0AW", "MSG:W1AW\0:HI", "\0WX:97035"]) {
    const r = parse(line);
    assert.equal(r.ok, false, JSON.stringify(line));
  }
  assert.equal(parse("WX:\u0663\u0661\u0662\u0663\u0664").ok, false, "non-ASCII digits are not ZIPs");
  assert.equal(parse("WX:\uFF19\uFF17\uFF10\uFF13\uFF15").ok, false, "fullwidth digits are not ZIPs");
});

test("modifier combinations: PRI, FMT, LANG in any order and case", () => {
  const ok = parse("MSG:W1AW:NEED WATER PRI:EMERGENCY FMT:ICS213");
  assert.ok(ok.ok && ok.template === "MSG" && ok.precedence === "EMERGENCY" && ok.format === "ICS213");
  const swapped = parse("MSG:W1AW:NEED WATER FMT:ICS213 PRI:WELFARE");
  assert.ok(swapped.ok && swapped.precedence === "WELFARE");
  const lower = parse("EMAIL:a@b.org:S:B pri:emergency");
  assert.equal(lower.ok, false); // lowercase is a CASE ghost, never silently accepted
  assert.match(!lower.ok ? lower.ghost : "", /^ERR:CASE KEY:EMAIL:a@b\.org:S:B PRI:EMERGENCY$/);
  const dup = parse("MSG:W1AW:HI PRI:EMERGENCY PRI:ROUTINE");
  assert.equal(dup.ok, false);
  assert.match(!dup.ok ? dup.ghost : "", /^ERR:DUPLICATE PRI/);
  for (const t of ["WX:97035", "POS:W1AW", "HFAsk:WHY"]) {
    const r = parse(`${t} PRI:EMERGENCY`);
    // WX/POS reject the suffix by grammar; HFAsk takes it as question text.
    if (t.startsWith("HFAsk")) assert.ok(!r.ok || !("precedence" in r));
    else assert.equal(r.ok, false);
  }
  fc.assert(
    fc.property(fc.constantFrom(...PRECEDENCES), fc.boolean(), fc.boolean(), (p, flip, lang) => {
      const mods = flip ? [`FMT:ICS213`, `PRI:${p}`] : [`PRI:${p}`, `FMT:ICS213`];
      const line = `MSG:W1AW:HELLO ${mods.join(" ")}`;
      const r = parse(line);
      assert.ok(r.ok && r.precedence === p && r.format === "ICS213");
      if (lang) {
        const s = splitLang(`${line} LANG:ES`);
        assert.ok(s.ok && s.lang === "ES");
      }
    }),
  );
});

test("EMAIL fields: CR, LF and header-like text cannot split into extra fields", () => {
  for (const line of [
    "EMAIL:a@b.org\r\nBcc: x@y.org:S:B",
    "EMAIL:a@b.org:S\r\nBcc: x@y.org:B",
    "EMAIL:a@b.org,x@y.org:S:B",
    "EMAIL:a@b.org\u2028:S:B",
  ]) {
    const r = parse(line);
    if (r.ok && r.template === "EMAIL") {
      assert.doesNotMatch(r.to, /[\s\0,]/, `address kept control or list chars: ${JSON.stringify(line)}`);
    }
  }
});

test("lines at the repair size limit: the KEY is never longer than 160 bytes unless it is the template example", () => {
  for (const n of [140, 150, 159, 160, 161, 162, 200]) {
    const r = parse(`msg w1aw ${"X".repeat(n)}`);
    if (r.ok) continue;
    const key = keyOf(r.ghost);
    assert.ok(new TextEncoder().encode(key).length <= 160 || Object.values(EXAMPLES).includes(key), `n=${n}`);
    assert.equal(parse(key).ok, true);
  }
});
