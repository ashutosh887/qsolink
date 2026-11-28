---
inclusion: always
---
# Structure

- `src/` gateway code: `templates.ts` (parser and ghost lines), `budget.ts`, `transport.ts`, `gateway.ts`, `agents.ts`, `server.ts`.
- `mcp/` stdio MCP servers. `proof/` request set, runner and results. `web/` the terminal page. `docs/` recorded evidence.
- `test/` tests, one file per module.
- `dict/` the published compression dictionary.
- `.kiro/specs/` specs, `.kiro/steering/` rules, `.kiro/agents/` the runtime agent and its hooks, `.kiro/hooks/scripts/` the hook scripts. Runtime hooks stay in the agent file so they never fire in development sessions.
- `notes/` is gitignored and holds private notes. Never reference it from code or public docs.
