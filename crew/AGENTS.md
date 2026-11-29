# AGENTS.md

Instructions for coding agents working in this repo.

## What this is
The Kiro Crew app in the `crew/` folder of the QSOLink repo. It polls `data/inbox/*.txt`, sends each line to the QSOLink gateway (`QSOLINK_URL/api/key`) and logs traffic. The gateway lives in the parent folder (`src/` at the repo root). Do not copy gateway code into `crew/`.

## Layout
- `app.json` Crew manifest. Use only fields from https://kiro.dev/docs/crew/apps/manifest or the App Kit manifest reference. `ui.entry` is relative to `ui/`.
- `agents/`, `skills/` the goal-owner agent and its skill.
- `src/traffic.mjs` row format, `src/poller.mjs` poll logic, `src/poll.mjs` poll entry, `scripts/poll.py` cron script, `src/proxy-auth.mjs` gateway signature check, `src/dashboard-server.mjs` backend.
- `ui/dist/index.mjs` dashboard page (default-export React component), `ui/index.html` and `ui/standalone.mjs` plain-DOM page for use outside Crew.
- `test/` one `node:test` file per module.
- `../.kiro/steering/crew-product.md` and `../.kiro/specs/keep-gateway-answering/` hold the rules and the spec.

## Rules
- Node 22.18 or later, plain ESM, no build step, no runtime dependencies.
- Run `npm test` in `crew/` (or at the repo root) before every commit. All tests must pass.
- Change the traffic row only together with `rowProblems`, its tests, the spec R4 and the README table.
- Never commit `data/` contents, or `.env`.
- Commits: Conventional Commits, `type(scope): subject`, lowercase, one line. One commit per finished outcome.
- Operator text goes into the page with `textContent` only.
