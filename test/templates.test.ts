// Tests for the template parser and ghost lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { parse, EXAMPLES, type Parsed } from "../src/templates.ts";

const keyOf = (ghost: string) => ghost.slice(ghost.indexOf(" KEY:") + 5);

test("parses each valid template", () => {
  assert.deepEqual(parse("WX:97035"), { ok: true, template: "WX", zip: "97035" });
  assert.deepEqual(parse("POS:W1AW"), { ok: true, template: "POS", callsign: "W1AW" });
  assert.deepEqual(parse("EMAIL:a@b.org:HI:SEND WATER: NOW"), {
    ok: true, template: "EMAIL", to: "a@b.org", subject: "HI", body: "SEND WATER: NOW",
  });
  assert.deepEqual(parse("MSG:K7ABC:ALL OK"), { ok: true, template: "MSG", callsign: "K7ABC", text: "ALL OK" });
  assert.deepEqual(parse("HFAsk:EVAC ROUTE ZONE 12"), { ok: true, template: "HFAsk", question: "EVAC ROUTE ZONE 12" });
});

test("malformed lines yield one ghost line whose KEY parses", () => {
  const bad = ["", "hello", "wx:97035", "WX:9703", "WX 97035", "POS:123", "EMAIL:nobody:S:B", "EMAIL:a@b.org:S", "MSG:W1AW", "HFAsk:", "FOO:bar"];
  for (const line of bad) {
    const r = parse(line);
    assert.equal(r.ok, false, line);
    if (!r.ok) {
      assert.equal(r.ghost.split("\n").length, 1);
      assert.ok(parse(keyOf(r.ghost)).ok, r.ghost);
    }
  }
});

test("lowercase template gets a case-specific ghost for that template", () => {
  const r = parse("wx:97035");
  assert.ok(!r.ok && r.ghost === "ERR:CASE KEY:WX:97035");
});

test("mechanical slips are repaired into the operator's own line", () => {
  const cases: [string, string][] = [
    ["wx:90012", "ERR:CASE KEY:WX:90012"],
    ["Hfask:FIRST AID FOR BURNS", "ERR:CASE KEY:HFAsk:FIRST AID FOR BURNS"],
    ["MSG N4HUR:BRIDGE OUT", "ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT"],
    ["PLEASE EMAIL:a@b.org:SAFE:AT SHELTER", "ERR:EXTRA WORDS KEY:EMAIL:a@b.org:SAFE:AT SHELTER"],
  ];
  for (const [line, want] of cases) {
    const r = parse(line);
    assert.ok(!r.ok && r.ghost === want, `${line} -> ${!r.ok && r.ghost}`);
  }
});

test("content errors fall back to the template example", () => {
  const r = parse("WX:9703");
  assert.ok(!r.ok && r.ghost === `ERR:BAD ZIP KEY:${EXAMPLES.WX}`);
});

const callsign = fc
  .tuple(
    fc.constantFrom("W", "K", "N", "AA", "KB", "VE", "G"),
    fc.integer({ min: 0, max: 9 }),
    fc.stringMatching(/^[A-Z]{1,3}$/),
  )
  .map(([p, d, s]) => `${p}${d}${s}`);
const upper = fc.stringMatching(/^[A-Z0-9][A-Z0-9 ]{0,18}[A-Z0-9]$/);
const noColon = fc.string({ unit: "grapheme", minLength: 1, maxLength: 20 }).filter((s) => !s.includes(":") && s === s.trim() && s.length > 0 && !/[\s@]/.test(s));
const trimmed = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s === s.trim() && s.length > 0);
const zip = fc.stringMatching(/^[0-9]{5}$/);

const request = fc.oneof(
  zip.map((z) => ({ line: `WX:${z}`, want: { ok: true, template: "WX", zip: z } as Parsed })),
  callsign.map((c) => ({ line: `POS:${c}`, want: { ok: true, template: "POS", callsign: c } as Parsed })),
  fc.tuple(callsign, trimmed).map(([c, t]) => ({ line: `MSG:${c}:${t}`, want: { ok: true, template: "MSG", callsign: c, text: t } as Parsed })),
  fc.tuple(noColon, trimmed).map(([u, b]) => ({
    line: `EMAIL:${u}@x.org:SUBJ:${b}`,
    want: { ok: true, template: "EMAIL", to: `${u}@x.org`, subject: "SUBJ", body: b } as Parsed,
  })),
  trimmed.map((q) => ({ line: `HFAsk:${q}`, want: { ok: true, template: "HFAsk", question: q } as Parsed })),
);

// Property 1: totality.
test("P1: parse never throws and returns a request or exactly one ghost line", () => {
  fc.assert(
    fc.property(fc.oneof(fc.string({ unit: "binary" }), fc.string({ unit: "grapheme" }), fc.constantFrom(...Object.values(EXAMPLES)).chain((e) => fc.string().map((x) => e + x))), (line) => {
      const r = parse(line);
      if (r.ok) return;
      assert.ok(!r.ghost.includes("\n"));
      assert.match(r.ghost, /^ERR:[A-Z0-9 ]+ KEY:/);
    }),
    { numRuns: 2000 },
  );
});

// Property 2: every ghost KEY is itself a valid template line.
test("P2: the KEY of any ghost line parses", () => {
  fc.assert(
    fc.property(fc.oneof(fc.string({ unit: "binary" }), fc.string({ unit: "grapheme" }), request.chain((r) => fc.constantFrom(r.line.toLowerCase(), r.line.replace(":", " "), "PLEASE " + r.line, r.line.slice(0, -1)))), (line) => {
      const r = parse(line);
      fc.pre(!r.ok);
      if (!r.ok) assert.ok(parse(r.ghost.slice(r.ghost.indexOf(" KEY:") + 5)).ok, r.ghost);
    }),
    { numRuns: 2000 },
  );
});

// Property 3: valid lines parse to their fields.
test("P3: any well-formed line of the five templates parses to its fields", () => {
  fc.assert(
    fc.property(request, ({ line, want }) => {
      assert.deepEqual(parse(line), want);
    }),
    { numRuns: 1000 },
  );
});

// Property 4: mechanical slips are repaired to the operator's own line, and the repair is a fixed point.
test("P4: a mechanical slip yields a KEY that parses to the original request, and re-parsing it is stable", () => {
  const slips: ((l: string) => string)[] = [
    (l) => l.replace(/^[^:]*/, (h) => h.toLowerCase()),
    (l) => l.replace(":", " "),
    (l) => "PLEASE " + l,
  ];
  fc.assert(
    fc.property(request, fc.constantFrom(...slips), ({ line, want }, slip) => {
      fc.pre(/[A-Za-z0-9]/.test(line.slice(line.indexOf(":") + 1)) && !line.includes(";")); // a leading ";" or text made only of punctuation is ambiguous with a separator slip, as in P25
      const r = parse(slip(line));
      fc.pre(!r.ok);
      if (r.ok) return;
      const key = r.ghost.slice(r.ghost.indexOf(" KEY:") + 5);
      const again = parse(key);
      assert.ok(again.ok, r.ghost);
      if (again.ok && r.ghost.match(/^ERR:(CASE|SEPARATOR|EXTRA WORDS) /)) assert.deepEqual(again, want);
      assert.deepEqual(parse(key), again);
    }),
    { numRuns: 1000 },
  );
});

// Ghost repair of the slips found in the proof review: callsign/ZIP case, semicolons, missing colon, spaces, trailing punctuation.
test("repair examples: case, separators, spaces and trailing punctuation", () => {
  const cases: [string, string][] = [
    ["POS:w1aw", "ERR:CASE KEY:POS:W1AW"],
    ["pos:w1aw", "ERR:CASE KEY:POS:W1AW"],
    ["MSG:w1aw:hello there", "ERR:CASE KEY:MSG:W1AW:hello there"],
    ["WX;97035", "ERR:SEPARATOR KEY:WX:97035"],
    ["MSG;W1AW;ALL SAFE", "ERR:SEPARATOR KEY:MSG:W1AW:ALL SAFE"],
    ["EMAIL;a@b.org;SAFE;AT SHELTER", "ERR:SEPARATOR KEY:EMAIL:a@b.org:SAFE:AT SHELTER"],
    ["WX 97035", "ERR:SEPARATOR KEY:WX:97035"],
    ["POS W1AW", "ERR:SEPARATOR KEY:POS:W1AW"],
    ["MSG:W1AW ALL SAFE", "ERR:SEPARATOR KEY:MSG:W1AW:ALL SAFE"],
    ["WX : 97035", "ERR:SPACES KEY:WX:97035"],
    ["WX:  97035", "ERR:SPACES KEY:WX:97035"],
    ["WX:97 035", "ERR:SPACES KEY:WX:97035"],
    ["WX:97035.", "ERR:PUNCTUATION KEY:WX:97035"],
    ["POS:W1AW;", "ERR:PUNCTUATION KEY:POS:W1AW"],
    ["97035", "ERR:NO TEMPLATE KEY:WX:97035"],
  ];
  for (const [line, want] of cases) {
    const r = parse(line);
    assert.ok(!r.ok && r.ghost === want, `${line} -> ${!r.ok && r.ghost}`);
  }
});

test("unrepairable content still gets the template example", () => {
  for (const [line, want] of [["WX:9703", EXAMPLES.WX], ["POS:123", EXAMPLES.POS], ["MSG:W1AW", EXAMPLES.MSG], ["HFAsk:", EXAMPLES.HFAsk]] as const) {
    const r = parse(line);
    assert.ok(!r.ok && keyOf(r.ghost) === want, line);
  }
});

const slip: Record<string, (l: string) => string> = {
  lower: (l) => l.replace(/^[^:]*/, (h) => h.toLowerCase()),
  space: (l) => l.replace(":", " "),
  semi: (l) => l.replace(/:/g, ";"),
  words: (l) => `PLEASE ${l}`,
  padded: (l) => l.replace(":", " : ") + "  ",
};

// Property 25: repair is faithful, and the KEY is a fixed point of parse.
test("P25: any slip on a request with no ';' or ':' in free text repairs to the original request, and the KEY never yields a ghost", () => {
  const plain = fc.oneof(
    zip.map((z) => `WX:${z}`),
    callsign.map((c) => `POS:${c}`),
    fc.tuple(callsign, upper).map(([c, t]) => `MSG:${c}:${t}`),
    fc.tuple(noColon.filter((s) => !s.includes(";")), upper).map(([u, b]) => `EMAIL:${u}@x.org:SUBJ:${b}`),
    upper.map((q) => `HFAsk:${q}`),
  );
  fc.assert(
    fc.property(plain, fc.constantFrom(...Object.keys(slip)), (line, name) => {
      const want = parse(line);
      assert.ok(want.ok, line);
      const r = parse(slip[name](line));
      assert.ok(!r.ok, slip[name](line));
      if (r.ok) return;
      const key = keyOf(r.ghost);
      const again = parse(key);
      assert.ok(again.ok, `${slip[name](line)} -> ${r.ghost}`);
      assert.deepEqual(again, want);
    }),
    { numRuns: 1500 },
  );
});

// Property 26: lowercase callsign or ZIP-line case never changes the content, only the case of the callsign.
test("P26: a lowercased callsign or template name repairs to the uppercase callsign with the text kept", () => {
  fc.assert(
    fc.property(callsign, upper, (c, t) => {
      const r = parse(`msg:${c.toLowerCase()}:${t}`);
      assert.ok(!r.ok && r.ghost === `ERR:CASE KEY:MSG:${c}:${t}`, !r.ok ? r.ghost : "parsed");
    }),
    { numRuns: 500 },
  );
});
