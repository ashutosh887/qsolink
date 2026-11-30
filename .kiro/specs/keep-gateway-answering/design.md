# Design: keep-gateway-answering

## Flow

```
Crew cron "poll-mailbox" (script, every 60 s, no model call)
  -> scripts/poll.py:run
     -> node src/poll.mjs
        -> pollOnce(): data/inbox/*.txt -> POST QSOLINK_URL/api/key -> data/outbox/<file>
                                                              -> data/traffic.jsonl (+1 row)
                                                              -> data/inbox/done/<file>
                                                              -> data/status.json
Crew backend src/dashboard-server.mjs
  GET .../api/traffic, .../api/status, /health, static ui/
Crew cron "keeper-check" (agent gateway-keeper, hourly) reads data/status.json
Crew page /apps/qsolink-crew -> ui/dist/index.mjs (default-export React component)
```

## Modules
- `src/traffic.mjs`: row format. `makeRow`, `rowProblems`, `isValidRow`, `toJsonl`, `parseJsonl`, `templateOf`, `callsignFromFile`, `ghostLine`. Pure functions. (R4)
- `src/poller.mjs`: `pollOnce(opts)` and `callGateway`. All paths, the URL, the clock and `fetch` are parameters, so tests run against temp folders and a fake gateway. (R1-R3)
- `src/poll.mjs`: reads `.env` from the app folder, calls `pollOnce`, prints one JSON line, exits 1 on gateway error.
- `scripts/poll.py`: the cron script. Runs `poll.mjs` with the app folder as working directory, calls `ctx.notify` and fails the run when the gateway is down, skips silently when nothing was processed.
- `src/proxy-auth.mjs`: verifies the gateway's `X-KiroCrew-Proxy-V2` signature so only Crew can read traffic from the backend.
- `src/dashboard-server.mjs`: `node:http` server with no dependencies. API routes match on suffix so they work at `/api/traffic` and behind the Crew proxy prefix. (R5)
- `ui/dist/index.mjs`: hand-written ESM page. Crew loads it with `React.lazy`, so it default-exports a React component and imports `react` and `@kirocrew/app-sdk` through the host import map. Operator text is a React text child, never HTML. `ui/index.html` and `ui/standalone.mjs` are a plain-DOM page for `npm run dashboard` outside Crew. (R5.4)
- `agents/gateway-keeper.json`, `skills/poll-mailbox/SKILL.md`: the goal owner and its instructions. (R6)

## Decisions
- **HTTP, not import.** The gateway is TypeScript run with type stripping, and in agent mode it spawns `kiro-cli` per line. Calling it over HTTP keeps this repo standalone, keeps the gateway's rate limit and link simulation in force, and lets the gateway run on another host.
- **Exactly-once by file moves.** The reply is written to the outbox before the row and the move. A crash after the outbox write is recovered on the next run by R3.3, so the gateway is not called twice. A crash between the row and the move can at worst skip no data; it cannot duplicate a gateway call.
- **Stop on 429 or 5xx.** Later files would fail the same way. Stopping keeps order and leaves them for the next minute.
- **Ghost lines from the poller** end with `QSOLINK_CALLSIGN` to keep 97.119(a) even when the gateway did not answer.
- **Cron runs a script, not an agent.** An agent cron costs one model turn a minute (1,440 a day). A `command` cron cannot be used: Crew starts it in an unrelated directory and refuses `${VAR:-default}`. A `script` cron (Python, resolved inside the app bundle) finds the app folder from `__file__`, runs node, and needs no model. The agent only runs once an hour (`keeper-check`) to read `data/status.json`.
- **Mailbox lives in `data/`.** `kirocrew app update` replaces the installed app folder but keeps `data/`, so `data/inbox`, `data/outbox`, the traffic log and the status file survive updates. `agentReadOnlyDirs: ["data"]` stops agents from writing there (R6.3).

## Correctness properties (tested)
Numbered KG-1 to KG-5 so they do not collide with Properties 1 to 31 of `qsolink-templates`.
- KG-1 Each processed file gives exactly one outbox file, one row and one `done/` move.
- KG-2 A gateway outage leaves the inbox unchanged and writes no outbox file or row.
- KG-3 Every written row passes `rowProblems` with no problems.
- KG-4 A second poll over the same inbox makes no gateway call.
- KG-5 Net-log totals equal the sum of their parts, and consecutive windows tile the traffic with no overlap and no skipped row (`crew/test/netlog.test.mjs`).

## Net log
- `src/netlog.mjs` counts rows into one entry; `src/net-log-run.mjs` and `scripts/net-log.py` run it from the hourly script cron `net-log`; `skills/net-log/SKILL.md` tells the keeper agent to read `data/net-log.txt` (R7).
- The reader skips torn lines, and `budgetForMode` reads `QSOLINK_MODE` against a table that a test compares with `src/budget.ts`.

