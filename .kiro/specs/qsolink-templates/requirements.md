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

## Correctness properties (for property-based tests)
- P1: For any line, the gateway produces exactly one reply.
- P2: For any line, the reply is at most the budget in bytes.
- P3: For any malformed line, the reply is exactly one ghost line whose KEY line parses.
- P4: For any non-ghost reply, the reply ends with the callsign.
- P5: For any text, `fitToBudget(text)` is within budget and is a prefix of the input plus `…TX CUT` when cut.
