---
inclusion: always
---
# Structure

- `src/` gateway code: `templates.ts` (parser, ghost lines, modifiers), `budget.ts`, `part97.ts`, `compress.ts`, `transport.ts`, `kiss.ts`, `gateway.ts`, `agents.ts`, `deliver.ts` (EMAIL over SMTP, MSG mailbox), `weather.ts` (NOAA with outage replay), `hfask.ts`, `adaption.ts` (optional model steps), `dict-grow.ts`, `drill.ts` (exercise mode), `winlink.ts` (B2F export), `report.ts` (after-action report), `server.ts`, `cli.ts`.
- `mcp/` stdio MCP servers (NOAA, aprs.fi, reply). `proof/` request set, runner and results. `site/` the public pages (React, Vite, Tailwind, shadcn/ui), built to `site/dist` and served by `src/server.ts`. `docs/` recorded evidence. `crew/` the Kiro Crew app. `powers/` the Kiro power. `scripts/` data fetch, dictionary growth, Gemma tooling. `api/` the Vercel function.
- `test/` tests, one file per module. `crew/test/` tests for the Crew app.
- `dict/` the published compression dictionary.
- `.kiro/specs/` specs, `.kiro/steering/` rules, `.kiro/agents/` the runtime agent, its red-team twin and the dev reviewer, `.kiro/hooks/` dev-only hooks, `.kiro/hooks/scripts/` the hook scripts, `.kiro/skills/` the add-template skill. Runtime hooks stay in the agent file so they never fire in development sessions.
