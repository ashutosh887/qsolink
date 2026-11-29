# Requirements: qsolink-templates

QSOLink is a gateway between licensed amateur radio operators on HF (no internet, 300 baud) and internet data. An operator sends exactly one line. The agent gets one turn and answers in one reply under a per-band byte budget (300 baud: 256 bytes).

## Glossary
- **Line**: the single inbound message from the operator.
- **Reply**: the single outbound message from the agent.
- **Ghost line**: a reply of the form `ERR:<REASON> KEY:<valid template line>`.
- **Budget**: maximum reply size in bytes for the band, from the per-mode table in `src/budget.ts`.

## Requirements

### R1 One-shot parsing
1. WHEN a line matches `WX:<5-digit ZIP>`, THE gateway SHALL parse it as a WX request.
2. WHEN a line matches `POS:<CALLSIGN>`, THE gateway SHALL parse it as a POS request.
3. WHEN a line matches `EMAIL:<TO>:<SUBJECT>:<BODY>` with a valid address and non-empty subject and body, THE gateway SHALL parse it as an EMAIL request. The body MAY contain `:`.
4. WHEN a line matches `MSG:<CALLSIGN>:<TEXT>`, THE gateway SHALL parse it as a MSG request.
5. WHEN a line matches `HFAsk:<QUESTION>` with a non-empty question, THE gateway SHALL parse it as an HFAsk request.
6. THE gateway SHALL NOT ask the operator a follow-up question for any line.

### R2 Ghost lines
1. IF a line is malformed, THEN THE gateway SHALL reply with exactly one ghost line.
2. THE ghost line SHALL carry `KEY:` followed by a line that parses as a valid template.
6. IF the only fault is mechanical (letter case of the template name, a space instead of the first colon, or words keyed before the template name), THEN THE ghost KEY SHALL be the operator's own line with that fault corrected, and the reason SHALL be `CASE`, `SEPARATOR` or `EXTRA WORDS`.
7. IF the fault is in the content (a bad ZIP, a bad callsign, a missing field), THEN THE ghost KEY SHALL be the template's example line.
3. IF the template name differs only by letter case, THEN THE ghost line SHALL name that template.
4. IF no data source answers, THEN THE reply SHALL be `ERR:NO SOURCE KEY:<the same template line to retry later>`.
5. IF a reply exceeds the budget, THEN THE gateway SHALL cut it to fit and end it with `…TX CUT`, and the hook SHALL report `ERR:BUDGET:<n>/<budget> BYTES`.

### R3 Budget
1. THE reply SHALL be at most the budget for the band, in bytes.
2. THE budget SHALL come from a per-mode table, not a constant in other code.

### R4 FCC Part 97
1. THE reply SHALL end with the station callsign (97.119(a)).
2. IF a request carries business or employer content, THEN THE reply SHALL be `ERR:PART97:NO BUSINESS TRAFFIC` followed by the callsign.
3. THE gateway SHALL NOT encrypt or obscure meaning (97.113(a)(4)). Any compression dictionary SHALL be published in `dict/` (97.309(a)(4)).

### R5 HFAsk with source
1. WHEN answering HFAsk, THE reply SHALL carry its source, compressed with the published dictionary, inside the budget.

### R6 Reply language (`LANG:<code>`)
1. WHEN a line ends with a space and `LANG:<code>` and the code is in the `LANGS` table in `src/templates.ts` (TL, ID, MS, VI, TH, ES), THE gateway SHALL parse the rest of the line with the five templates' own grammar.
2. IF the code is not in the table, THEN THE ghost line SHALL be `ERR:BAD LANG <codes> KEY:<line without the suffix>`. IF only the letter case of the code or the label is wrong, THEN THE reason SHALL be `CASE` and the KEY SHALL be the line with `LANG:<CODE>` corrected.
3. WHERE model steps are enabled, WHEN a reply is an answer (not an `ERR:` or `NO SOURCE` line) and a language was requested, THE gateway SHALL ask the translation model for the reply in that language.
4. THE gateway SHALL send the translation only if it is within the budget, ends with the callsign once, keeps every digit run and every `SRC:` tag of the English reply, and carries no business wording. Otherwise THE gateway SHALL send the English reply.

### R7 Squeeze instead of cut
1. WHERE model steps are enabled, WHEN the agent's text would be cut to fit the budget, THE gateway SHALL ask the squeeze model to rewrite it to fit.
2. THE gateway SHALL use the rewrite only if it fits the room left for the callsign and keeps every digit run of the source. Otherwise THE reply SHALL be the cut reply of R2.5.
3. WHEN an HFAsk answer would be cut, THE rewrite SHALL be made from the uncompressed source answer and compressed with the published dictionary afterwards (R4.3).

### R8 Free text to a template line
1. WHERE model steps are enabled, WHEN a line has no template (`ERR:NO TEMPLATE` or `ERR:UNKNOWN TEMPLATE`), THE gateway SHALL ask the suggestion model for one template line.
2. THE ghost KEY SHALL be the suggestion only if it parses as a template, fits the reply with the callsign, uses no digit run, address or callsign that the operator did not write, and carries no business wording. Otherwise THE ghost line SHALL be the one R2 gives.
3. THE gateway SHALL NOT act on a suggestion. The operator keys it as a new line (R1.6).

### R9 Claim check on rewritten HFAsk answers
1. WHERE model steps are enabled, WHEN an HFAsk rewrite passes R7.2, THE gateway SHALL ask the claim model to name every claim in the rewrite that the source does not state.
2. IF a claim is named, THEN THE reply SHALL be the source's first sentence, compressed and fitted. IF the check gives no usable answer, THEN THE reply SHALL be the cut reply of R2.5.

### R10 Model steps are optional and fail safe
1. THE model steps SHALL be off unless `ADAPTION_API_KEY` is set and `QSOLINK_ADAPTION=1`. WHEN they are off, THE gateway SHALL make no model call.
2. IF a model call fails (no key, network error, timeout, non-200 status, malformed or cut-off output) or its output fails a check, THEN THE reply SHALL be exactly the reply the model-free path gives.
3. THE API key SHALL appear only in the request's `Authorization` header: not in logs, replies, files or the repository.
4. THE steps SHALL use these models: LANG `nemotron-SEA-LION-v4.8-120b-a12b`, squeeze and claim check `deepseek-v4-flash`, suggestion `glm-5.3-flash`. The Kiro agent stays the runtime that answers; the model steps run around it.

## Correctness properties
The properties derived from these requirements, with the tests that check them, are in `design.md` (Properties 1 to 21).
