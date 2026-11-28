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
