---
name: poll-mailbox
description: How the QSOLink mailbox works and how to read the result of a poll.
triggers: [mailbox, poll, inbox, outbox, qsolink, ghost]
always: false
---

# Poll the mailbox

- One operator line per file in `data/inbox/*.txt`. The file name starts with the operator callsign (`W1AW.txt`, `W1AW-7_0930.txt`).
- The `poll-mailbox` cron script (`scripts/poll.py`) runs `node src/poll.mjs` every 60 s. It posts each line to `$QSOLINK_URL/api/key` (default `http://localhost:8787`), writes the reply to `data/outbox/<name without .txt>-<ms>.txt` (the traffic row's `file` field names it), appends a row to `data/traffic.jsonl` and moves the inbox file to `data/inbox/done/`.
- `data/status.json` holds the last poll: `{time, ok, gateway, processed, pending, error}`. `ok: false` means the gateway was unreachable, rate limited (20 requests a minute) or failing. Files stay in `data/inbox/` and are retried on the next run. A notification goes out when the gateway first fails and when it recovers, not on every failed poll.
- A reply that starts with `ERR:` is a ghost line. Its `KEY:` part is the exact line the operator should send next. Report it, do not fix it.
- Replies must end with the station callsign (47 CFR 97.119(a)) and fit the gateway byte budget. The gateway enforces both.
- Read `data/`. Never write to it: the app marks it read-only for agents.
