---
name: net-log
description: How the hourly QSOLink net log is made and how to report it.
triggers: [net log, after-action, traffic summary, ghost rate, byte budget, cached weather]
always: false
---

# Net log

- The `net-log` cron script (`scripts/net-log.py`) runs `node src/net-log-run.mjs` every hour with no model call. Code counts the rows of `data/traffic.jsonl` written since the previous entry and reads `data/outbox/` for failure reasons and `CACHED` weather replies.
- `data/net-log.jsonl` gets one JSON entry per hour that had traffic. `data/net-log.txt` holds the latest after-action summary in plain sentences. An hour with no traffic writes nothing.
- Entry fields: `from`, `to`, `total`, `byTemplate`, `ok`, `ghosts`, `rejected`, `ghostRatePct`, `avgBytes`, `maxBytes`, `budget`, `budgetUsePct`, `overBudget`, `cached`, `failures`, `topFailure`.
- Report the numbers as written. Never recompute, round or estimate them. If a number looks wrong, say which field and quote the entry.
- A high ghost-line rate or an `overBudget` above 0 is worth one line to the owner. `cached` above 0 means NOAA was unreachable and the gateway replayed its last forecast.
- Read `data/`. Never write to it: the app marks it read-only for agents.
