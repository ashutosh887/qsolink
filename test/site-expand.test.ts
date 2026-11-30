// Tests for the site's dictionary reading (site/src/lib/expand.ts) against src/compress.ts and the proof set's HFAsk answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { DICTIONARY, compress, expand } from "../src/compress.ts";
import { hfaskAgent, staticSearch } from "../src/hfask.ts";
import { parse } from "../src/templates.ts";
import { expandReading } from "../site/src/lib/expand.ts";

const proofHFAsk = readFileSync(new URL("../proof/messages.jsonl", import.meta.url), "utf8")
  .split("\n").filter(Boolean).map((l) => JSON.parse(l) as { line: string; malformed: boolean; template: string })
  .filter((m) => m.template === "HFAsk" && !m.malformed).map((m) => m.line);

test("the proof set's HFAsk answers expand to the same reading as src/compress.ts expand()", async () => {
  assert.ok(proofHFAsk.length > 0);
  const agent = hfaskAgent(staticSearch, { callsign: "K1ABC" });
  let withTokens = 0;
  for (const line of proofHFAsk) {
    const req = parse(line);
    if (!req.ok) continue;
    const reply = await agent(req as never, line);
    if (!reply) continue;
    const reading = expandReading(reply);
    if (reading === null) { assert.equal(expand(reply), reply.replace(/\s+/g, " ").trim().toUpperCase()); continue; }
    withTokens++;
    assert.equal(reading.toUpperCase(), expand(reply));
    assert.equal(compress(reading), compress(expand(reply)));
  }
  assert.ok(withTokens > 0, "some proof answers carry dictionary tokens");
});

test("FLSHFLD and FLDRD read as FLASH FLOOD and FLOODED ROAD", () => {
  assert.equal(expandReading("FLSHFLD: MOVE TO HIGHER GROUND. NEVER DRIVE THROUGH A FLDRD. K1ABC"), "FLASH FLOOD: MOVE TO HIGHER GROUND. NEVER DRIVE THROUGH A FLOODED ROAD. K1ABC");
  assert.equal(expandReading("QUEUED MSG TO W1AW K1ABC"), null);
});

test("expandReading(compress(text)) round-trips with expand(compress(text)) for any text built from dictionary phrases", () => {
  const phrases = Object.values(DICTIONARY);
  fc.assert(fc.property(fc.array(fc.oneof(fc.constantFrom(...phrases), fc.constantFrom("AT", "NOW", "42", "ROUTE 9", ".")), { minLength: 1, maxLength: 12 }), (parts) => {
    const c = compress(parts.join(" "));
    const reading = expandReading(c) ?? c;
    assert.equal(reading.toUpperCase(), expand(c));
  }));
});
