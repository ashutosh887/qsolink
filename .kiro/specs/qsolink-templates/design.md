# Design: qsolink-templates

## Flow
Operator line → `Transport` (300 baud, fades, drops) → `kiro-cli chat --v3 --no-interactive --agent qsolink` → reply → `Transport` back.

## Components
- `src/templates.ts`: `parse(line)` returns a parsed request or a ghost line (R1, R2). A failed line is retried against mechanical repairs; the first repair that parses becomes the ghost KEY (R2.6).
- `src/budget.ts`: per-mode budget table, `withinBudget`, `fitToBudget` (R2.5, R3).
- `src/transport.ts`: `Transport` interface and `ThrottledLink`, a seeded simulator reporting airtime instead of sleeping.
Hooks are declared in the agent file (`.kiro/agents/qsolink.json`, `hooks` field) so they run only for the runtime agent.
- `.kiro/hooks/scripts/template.mjs` (UserPromptSubmit): parses the line, adds the parsed template to context, prints the ghost line on a bad line. CLI V3 cannot block here.
- `.kiro/hooks/scripts/budget.mjs` (PreToolUse on `send_reply`): exits 2 over budget (R3).
- `.kiro/hooks/scripts/part97.mjs` (PreToolUse on `send_reply`): exits 2 without the callsign or with business content (R4).
- `.kiro/agents/qsolink.json`: tools limited to `@noaa`, `@aprs`, `send_reply`, read on `dict/`.

## Decisions
- Hooks live in the repo, so the decisions are visible and tested without a model.
- The parser is deterministic code. The model only writes the answer text.
- The link reports airtime and does not sleep, so proof runs are fast and repeatable. Fades are per byte, so longer transmissions fade more often.
- The proof measures operator sessions of up to 3 round trips, because a silent failure costs the operator a full extra round trip.

## Correctness properties
Each property holds for every input in its stated domain. Tests use fast-check; the test file and name are given per property.

### Property 1: Parser totality
For any string, `parse` returns either a parsed request or exactly one ghost line (`ERR:<REASON> KEY:<line>`, no newline), and does not throw.
**Validates: R1.6, R2.1**. Test: `test/templates.test.ts` "P1".

### Property 2: Ghost KEY always parses
For any string that fails to parse, the line after ` KEY:` in the ghost parses as a valid template.
**Validates: R2.1, R2.2**. Test: `test/templates.test.ts` "P2".

### Property 3: Well-formed lines parse to their fields
For any well-formed line of the five templates with random fields (EMAIL body may contain `:`), `parse` returns a request carrying exactly those fields.
**Validates: R1.1 to R1.5**. Test: `test/templates.test.ts` "P3".

### Property 4: Repair is faithful and idempotent
For any valid request line with a mechanical slip (template name case, space for the first colon, words before the name), the ghost KEY parses to the same request as the original line, and parsing the KEY again gives the same result.
**Validates: R2.3, R2.6**. Test: `test/templates.test.ts` "P4".

### Property 5: fitToBudget fits and keeps UTF-8 whole
For any text and mode, `fitToBudget(text, mode)` is at most the mode's budget in bytes, decodes as valid UTF-8, and equals the input when the input already fits.
**Validates: R2.5, R3.1, R3.2**. Test: `test/budget.test.ts` "P5".

### Property 6: A cut is a maximal prefix plus the mark
For any text over the budget, the result ends with `…TX CUT`, the rest is a prefix of the input, and the next input character would not have fit.
**Validates: R2.5**. Test: `test/budget.test.ts` "P6".

### Property 7: fitToBudget is idempotent
For any text and mode, fitting an already fitted reply changes nothing, and the result satisfies `withinBudget`.
**Validates: R3.1**. Test: `test/budget.test.ts` "P7".

### Property 8: Compression is idempotent and shortens
For any text, `compress(compress(x)) = compress(x)`. For any text built from dictionary phrases, `compress` does not lengthen it. Every token is shorter in bytes than its phrase.
**Validates: R5.1, R4.3**. Test: `test/compress.test.ts` "P8".

### Property 9: Compression round trip
For any text built from dictionary phrases and ordinary words, `expand(compress(x))` equals `x` uppercased with whitespace normalised.
**Validates: R4.3, R5.1**. Test: `test/compress.test.ts` "P9" and the earlier round-trip test.

### Property 10: Source shortening
For any URL and byte limit, `shortSource` is within the limit and has no scheme, `www.`, query or fragment.
**Validates: R5.1**. Test: `test/compress.test.ts` "P10".

### Property 11: finalize output
For any text, mode and station callsign, `finalize` returns one line within the budget ending with ` <callsign>`.
**Validates: R3.1, R4.1**. Test: `test/gateway.test.ts` "P11".

### Property 12: Business requests are refused before the agent
For any parsed request with business wording in a field, `handle` returns `ERR:PART97:NO BUSINESS TRAFFIC <callsign>` and does not call the agent.
**Validates: R4.2**. Test: `test/gateway.test.ts` "P12".

### Property 13: Business agent output never goes out
For any valid line and any agent text containing business wording, the reply is the refusal.
**Validates: R4.2**. Test: `test/gateway.test.ts` "P13".

### Property 14: Every reply is one signed line within budget
For any line, mode, callsign and agent output, `handle` returns one line within the mode's budget that ends with the callsign. Includes the earlier P1 to P4 gateway test (one reply, within budget, signed, ghost KEY parses).
**Validates: R1.6, R2.1, R3.1, R4.1**. Test: `test/gateway.test.ts` "P14" and "P1/P2/P4", "P3".

## Findings from property runs
- Three dictionary entries lengthened text: `BLAZE` (fire), `SMOKY` (smoke), `MEALS` (food). `compress("food")` was `MEALS`, one byte longer. Shrunk counterexample: `"food"`. Fixed in task 17: `BLAZE` removed, `SMOKY` is now `SMK`, `MEALS` is now `FOD`, and Property 8 covers every entry.
