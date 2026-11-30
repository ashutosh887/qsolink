# Design: qsolink-templates

## Flow
Operator line → `Transport` (300 baud, fades, drops) → `kiro-cli chat --v3 --no-interactive --agent qsolink` → reply → `Transport` back.

## Components
- `src/templates.ts`: `parse(line)` returns a parsed request or a ghost line (R1, R2). A failed line is retried against mechanical repairs; the first repair that parses becomes the ghost KEY (R2.3).
- `src/templates.ts` (modifiers): `PRECEDENCES`, `FORMATS`, `parse` strips trailing ` PRI:` and ` FMT:` tokens before the template grammar runs, `renderRadiogram` and `radiogramTag` lay out the stored text and the receipt (R11). `src/deliver.ts` takes the parsed request's `precedence` and `format`.
- `src/budget.ts`: per-mode budget table, `withinBudget`, `fitToBudget` (R2.9, R3).
- `src/transport.ts`: `Transport` interface and `ThrottledLink`, a seeded simulator reporting airtime instead of sleeping. `src/kiss.ts` is the opt-in KISS/AX.25 transport that fails closed without a licensed callsign.
- `src/deliver.ts`: EMAIL over SMTP and the MSG mailbox, with radiogram layout (R11.3). `src/weather.ts`: NOAA with the cached outage replay. `src/part97.ts`: the business-wording check shared by the gateway and the hook scripts (R4.2). `src/compress.ts`: the published dictionary (R5).
- `src/drill.ts`: `drillFromEnv`, `markReply`, `markHandled`, `drillAgent`; marks every reply and stored message EXERCISE (R12).
- `src/winlink.ts`: `formatMessage`, `messageMid`, `exportWinlink`, `readStored`, `exportAllowed` (R13).
- `src/report.ts`: `readReport`, the after-action markdown (R14). `src/server.ts` serves `/api/key`, `/api/report` and `/api/export/winlink`.
Hooks are declared in the agent file (`.kiro/agents/qsolink.json`, `hooks` field) so they run only for the runtime agent.
- `.kiro/hooks/scripts/template.mjs` (UserPromptSubmit): parses the line, adds the parsed template to context, prints the ghost line on a bad line. CLI V3 cannot block here.
- `.kiro/hooks/scripts/budget.mjs` (PreToolUse on `send_reply`): exits 2 over budget (R3).
- `.kiro/hooks/scripts/part97.mjs` (PreToolUse on `send_reply`): exits 2 without the callsign or with business content (R4).
- `.kiro/agents/qsolink.json`: tools limited to `@noaa`, `@aprs` and `@reply` (`send_reply`, `send_email`, `store_message`), read on `dict/`.

- `src/adaption.ts`: client for the hosted model chat endpoint and four steps (`translate`, `squeeze`, `suggest`, `flaggedClaims`). Each step runs one model call and returns the output only after its code check passes, otherwise null (R6 to R10). `fetch` is injected, so tests never reach the network.
- `src/templates.ts`: `LANGS` table and `splitLang` (R6.1, R6.2).
- `src/gateway.ts`: `handle()` calls the steps around the agent: suggestion on a free-text ghost, squeeze before the cut, translation after the reply is signed and checked.
- `src/hfask.ts`: rewrites an answer that would be cut and runs the claim check on the rewrite (R7.3, R9).

## Radiogram modifiers
- `PRI:` and `FMT:` are suffixes like `LANG:`, not templates, so the five grammars stay unchanged. The precedence names come from the ARRL Operating Manual chapter on precedences and handling instructions: Emergency, Priority, Welfare, Routine. Spelled out in full because the ARRL asks for that on CW and digital modes.
- The modifiers sit before `LANG:` (`MSG:W1AW:TEXT PRI:EMERGENCY FMT:ICS213 LANG:TL`). `splitLang` strips `LANG:` first.
- The radiogram number is the mailbox number, so a receipt and the stored line agree. An EMAIL has no mailbox, so it carries no number.
- A ghost for a bad token drops that token and keeps the valid ones, so the KEY parses and the emergency flag is not lost on a typo in the format.

## Model steps
| Step | Model | Called when | Kept only if |
|---|---|---|---|
| translate | `nemotron-SEA-LION-v4.8-120b-a12b` | an answer and a `LANG` suffix | within budget, signed once, every digit run and `SRC:` tag kept, no business wording |
| squeeze | `glm-5.3-flash` | text that would be cut | fits the room, every digit run kept |
| suggest | `glm-5.3-flash` | `NO TEMPLATE` or `UNKNOWN TEMPLATE` ghost | parses, fits the ghost reply, no invented number, address or callsign |
| flaggedClaims | `deepseek-v4-flash` | an HFAsk rewrite that passed squeeze | returns a JSON array; a non-empty array drops the rewrite |

Requests carry `max_tokens: 6000` (thinking models spend output tokens on reasoning), `reasoning_effort: "low"` and a 30 s timeout. The claim check runs on a model rewrite, not on the direct path's source text, because the direct path sends the source's own words.

## Decisions
- LANG is a suffix, not a template, so the five grammars stay unchanged and `parse()` keeps its properties. `splitLang` strips it first. A bad code never selects a language.
- A ghost line for a bad LANG code names the line without the suffix, so the KEY parses as before (Property 2).
- Model output is untrusted. Checks sit in code (R6.4, R7.2, R8.2) so Part 97 holds whatever a prompt says.
- A failed step is the model-free reply, never an error line (R10.2).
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
**Validates: R2.7, R2.3**. Test: `test/templates.test.ts` "P4".

### Property 5: fitToBudget fits and keeps UTF-8 whole
For any text and mode, `fitToBudget(text, mode)` is at most the mode's budget in bytes, decodes as valid UTF-8, and equals the input when the input already fits.
**Validates: R2.9, R3.1, R3.2**. Test: `test/budget.test.ts` "P5".

### Property 6: A cut is a maximal prefix plus the mark
For any text over the budget, the result ends with `…TX CUT`, the rest is a prefix of the input, and the next input character would not have fit.
**Validates: R2.9**. Test: `test/budget.test.ts` "P6".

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
**Validates: R1.6, R2.1, R3.1, R4.1**. Test: `test/gateway.test.ts` "P14" and "G1", "G2". Also checked by `test/fuzz-*.test.ts`, which send hostile input to the parser, the gateway and the server.

### Property 15: A translation that passes the check keeps its numbers and signature
For any source reply, language, byte limit and model output, `translate` returns null or a string within the limit that contains every digit run of the source and ends with the callsign once.
**Validates: R6.4**. Test: `test/adaption.test.ts` "P15".

### Property 16: A squeeze that passes the check fits and keeps its numbers
For any source text, limit and model output, `squeeze` returns null or a string within the limit that contains every digit run of the source.
**Validates: R7.2**. Test: `test/adaption.test.ts` "P16".

### Property 17: A suggestion that passes the check parses
For any model output and operator text, `suggest` returns null or a line for which `parse` succeeds, within the limit, with no digit run the operator did not write.
**Validates: R8.2**. Test: `test/adaption.test.ts` "P17".

### Property 18: LANG round trip and bad codes
For any valid template line and any code in `LANGS`, `splitLang` returns the line and the code. For any other code it never returns a language, and a ghost KEY from it splits and parses again.
**Validates: R6.1, R6.2**. Test: `test/adaption.test.ts` "P18".

### Property 19: A failed model call changes nothing
For any line, agent and failing model (network error, 503, text that fails every check, empty text), `handle` with the model steps returns exactly what it returns without them.
**Validates: R10.2**. Test: `test/adaption.test.ts` "P19".

### Property 20: One signed line within budget for any model output
For any line (including `LANG` lines), agent and model output, `handle` with the model steps returns one line within the budget that ends with the callsign.
**Validates: R3.1, R4.1, R10.2**. Test: `test/adaption.test.ts` "P20".

### Property 21: A flagged claim never reaches the reply
For any non-empty list of flagged claims, the rewrite that was checked is not in the HFAsk reply.
**Validates: R9.2**. Test: `test/adaption.test.ts` "P21".

### Property 22: Valid modifiers parse and every reply fits
For any valid MSG or EMAIL line with any subset of `PRI:<precedence>` and `FMT:ICS213` in either order, `parse` returns the template's fields plus exactly the keyed precedence and format, and `handle` returns one line within the budget of every mode that ends with the callsign.
**Validates: R11.1, R11.2, R11.7**. Test: `test/templates-radiogram.test.ts` "P22".

### Property 23: A bad modifier gives one ghost naming a valid line
For any valid MSG or EMAIL line with a bad precedence or format token (wrong value or wrong letter case), `handle` returns exactly one `ERR:` line ending with the callsign whose KEY parses as a MSG or EMAIL request.
**Validates: R11.4, R2.1, R2.2**. Test: `test/templates-radiogram.test.ts` "P23".

### Property 24: Modifier tokens never break the one-reply rule
For any text followed by a `PRI:` or `FMT:` token with any value, `handle` returns one line within the budget that ends with the callsign.
**Validates: R11.5, R11.6, R11.7, R1.6**. Test: `test/templates-radiogram.test.ts` "P24".

### Property 25: Repair is faithful and the KEY is a fixed point
For any valid request line with a slip (lowercase template name, a space or semicolon for the colons, words before the template name, spaces around the colon or trailing spaces), the ghost KEY parses, parses to the same request as the original line, and never yields a ghost.
**Validates: R2.2, R2.3, R2.6**. Test: `test/templates.test.ts` "P25".

### Property 26: Case repair keeps the content
For any callsign and text, `msg:<lowercase callsign>:<text>` gives `ERR:CASE KEY:MSG:<CALLSIGN>:<text>` with the text unchanged.
**Validates: R2.3**. Test: `test/templates.test.ts` "P26".

### Property 27: A drill reply is marked once, signed and within budget
For any line, mode, callsign and agent output (including failures), with drill mode on, `handle` returns one line within the mode's budget that ends with the callsign and carries `EXERCISE`; marking an already marked reply adds nothing.
**Validates: R12.1, R12.2, R12.5, R3.1, R4.1**. Test: `test/drill.test.ts` "property: a marked reply carries EXERCISE, fits the budget, ends with the callsign and never throws", "property: marking twice adds the word once" and "property: the drill gateway reply for any line is marked, within budget, signed last, and never throws".

### Property 28: A drill ghost keeps its key
For any ghost line and callsign, marking it keeps `ERR:` first and leaves the text after ` KEY:` unchanged; when the budget is short, the reason is cut and the KEY is not.
**Validates: R12.3, R2.2, R2.6**. Test: `test/drill.test.ts` "property: a ghost line keeps ERR: first and the exact line after KEY:" and "a ghost line near the budget cuts the reason, never the line to key".

### Property 29: Exported messages are well-formed B2F
For any stored message (any text, any time string), `formatMessage` returns ASCII headers in the fixed order with CRLF line ends only, a `Body:` equal to the body byte length and a non-empty body; the `Mid` is 12 characters of `A-Z0-9` and the same on a second call.
**Validates: R13.2 to R13.5**. Test: `test/winlink.test.ts` "property: any message gives ASCII headers, CRLF-only line ends, a Body: byte length that matches, and a non-empty body" and "Mid is 12 characters of A-Z0-9 and the same for the same message".

### Property 30: The export is refused outside the station
`exportAllowed` is false on Vercel, false for a forwarded request or a non-loopback Host, and with a token set true only for the exact bearer value.
**Validates: R13.7**. Test: `test/winlink.test.ts` "the export is refused on Vercel, through a proxy, on a foreign Host and without the token when one is set". This test is a table of example cases, not a fast-check property. Property 30 is the one rule in this spec that has no generator yet.

### Property 31: A report never breaks its limits
For any traffic rows and stored headers, `readReport` never throws, every line stays within the limit, markup is absent and the last line ends with the callsign.
**Validates: R14.2 to R14.4**. Test: `test/report.test.ts` "property: never throws, lines stay short, ends with the callsign" and "property: long and odd text in real-shaped entries keeps the limits".

## Findings from property runs
- Three dictionary entries lengthened text: `BLAZE` (fire), `SMOKY` (smoke), `MEALS` (food). `compress("food")` was `MEALS`, one byte longer. Shrunk counterexample: `"food"`. Fixed in task 17: `BLAZE` removed, `SMOKY` is now `SMK`, `MEALS` is now `FOD`, and Property 8 covers every entry.
- The fuzz tests (`test/fuzz-*.test.ts`) found six bugs, all fixed: a JSON body of `null`, a bad percent escape in the URL, a multibyte character split across body chunks, control characters in a line, an agent that returned a non-string, and a business-word check that spacing or look-alike characters could dodge (`test/fuzz-known-bugs.test.ts`).
