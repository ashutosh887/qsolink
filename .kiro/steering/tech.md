---
inclusion: always
---
# Tech

- TypeScript on Node 22+, run directly with type stripping. The gateway has no build step and no runtime dependencies unless needed. The public page in `site/` is React with Vite, Tailwind and shadcn/ui, built to `site/dist`.
- `kiro-cli chat --v3 --no-interactive --agent qsolink` is the runtime for each inbound message. `KIRO_API_KEY` stays in the environment, never in the repo.
- A `Transport` interface sits in front of a local link throttled to 300 baud with injected fades and drops. Nothing transmits on air.
- NOAA (api.weather.gov, no key, send a User-Agent) and APRS (aprs.fi, key in `.env`, credit aprs.fi) are MCP servers.
- MailHog handles email in the demo. No real mail is sent.
- Byte budgets live in `src/budget.ts` as a per-mode table. Never hard-code 256 elsewhere.
- Tests use `node:test`; property tests use fast-check.
