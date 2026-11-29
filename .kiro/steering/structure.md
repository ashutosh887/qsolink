---
inclusion: always
---
# Structure

- `src/` gateway code: `templates.ts` (parser and ghost lines), `budget.ts`, `transport.ts`, `gateway.ts`, `agents.ts`, `deliver.ts` (EMAIL over SMTP, MSG mailbox), `weather.ts` (NOAA with outage replay), `server.ts`.
- `mcp/` stdio MCP servers. `proof/` request set, runner and results. `site/` the public page (React, Vite, Tailwind, shadcn/ui), built to `site/dist` and served by `src/server.ts`. `docs/` recorded evidence.
- `test/` tests, one file per module.
- `dict/` the published compression dictionary.
- `.kiro/specs/` specs, `.kiro/steering/` rules, `.kiro/agents/` the runtime agent and its hooks, `.kiro/hooks/scripts/` the hook scripts. Runtime hooks stay in the agent file so they never fire in development sessions.
