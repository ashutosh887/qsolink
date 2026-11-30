# Requirements: keep-gateway-answering

The QSOLink Crew app runs the QSOLink gateway unattended. A Crew cron job polls a mailbox every minute, passes each operator line to the gateway, stores the reply and logs the traffic. A Crew agent owns the goal "keep the QSOLink gateway answering".

## Glossary
- **Inbox file**: `data/inbox/<CALLSIGN>[-_.suffix].txt`, holding one operator line (the first non-empty line).
- **Gateway**: the QSOLink server at `QSOLINK_URL` (default `http://localhost:8787`), endpoint `POST /api/key` with body `{"line": "..."}`.
- **Ghost line**: a reply starting `ERR:`; its `KEY:` part is the next line to key.
- **Traffic row**: one JSON object per line in `data/traffic.jsonl`.

## R1 Polling
1. THE app SHALL declare a script cron job that runs every 60 seconds without a model call.
2. WHEN the poll runs, THE poller SHALL read every `*.txt` file directly in `data/inbox/`, in file-name order.
3. WHEN a file was modified less than 1 second ago, THE poller SHALL skip it until the next run.
4. THE poller SHALL handle at most `QSOLINK_MAX_PER_RUN` files per run (default 10), so it stays under the gateway limit of 20 requests a minute.

## R2 Gateway call
1. WHEN an inbox file is read, THE poller SHALL send its line to `QSOLINK_URL` + `/api/key` as one POST.
2. IF the gateway is unreachable, answers 429 or answers 5xx, THEN THE poller SHALL stop the run, leave the file and later files in `data/inbox/`, and exit with code 1.
3. IF the gateway answers any other 4xx, THEN THE poller SHALL write the ghost line `ERR:REJECTED KEY:WX:97035 <CALLSIGN>`.
4. IF a line is longer than 300 characters, THEN THE poller SHALL write a ghost line without calling the gateway.

## R3 Outputs
1. WHEN a reply is received, THE poller SHALL write it to `data/outbox/<same file name>`.
2. WHEN a reply is written, THE poller SHALL append one traffic row to `data/traffic.jsonl` and move the inbox file to `data/inbox/done/`.
3. IF `data/outbox/<file name>` already exists, THEN THE poller SHALL move the inbox file to `data/inbox/done/` without calling the gateway or adding a row.
4. WHEN a run ends, THE poller SHALL write `data/status.json` with time, ok, gateway, processed, pending and error.

## R4 Traffic row
1. THE traffic row SHALL contain exactly: `time` (ISO 8601 UTC), `callsign`, `template`, `bytes`, `lineBytes`, `ghost`, `status`, `file`.
2. THE `bytes` field SHALL be the UTF-8 byte length of the reply.
3. THE `ghost` field SHALL be the next line to key when the reply is a ghost line, and null otherwise.
4. THE `template` field SHALL be one of `WX`, `POS`, `EMAIL`, `MSG`, `HFAsk`, or `UNKNOWN`.

## R5 Dashboard
1. THE app SHALL declare a dashboard page that lists traffic rows newest first, with time, callsign, template, bytes and ghost line.
2. THE dashboard SHALL show whether the last poll reached the gateway.
3. WHEN `data/traffic.jsonl` holds a line that is not a valid row, THE dashboard endpoint SHALL skip it.
4. THE dashboard SHALL insert operator text as text, never as HTML.

## R6 Goal owner
1. THE app SHALL ship an agent whose stated goal is "keep the QSOLink gateway answering".
2. WHEN the poll fails, THE agent SHALL report the failing URL and one command to fix it.
3. THE agent SHALL NOT write replies, delete inbox files or edit `data/traffic.jsonl`. THE manifest SHALL list `data` in `agentReadOnlyDirs`.
4. WHEN the poll finds the gateway down, THE cron script SHALL notify the owner and fail the run.

## R7 Net log
1. THE app SHALL declare a script cron job that runs every 3600 seconds without a model call.
2. WHEN it runs, THE script SHALL read the traffic rows written since the last entry and append one JSON entry to `data/net-log.jsonl` with the window start and end, messages per template, ghost lines, the ghost-line rate, reply bytes against the byte budget, cached weather replies and the most frequent failure reason.
3. THE windows of two consecutive entries SHALL NOT overlap and SHALL NOT skip a row.
4. THE script SHALL write a plain-text summary to `data/net-log.txt` that carries the same numbers as the entry.
5. WHEN `data/net-log.jsonl` holds a torn line, THE reader SHALL skip it. WHEN a window is empty, THE entry SHALL hold zeros and no top failure.
6. THE failure reason SHALL drop the trailing callsign and the EXERCISE marker, so a drill ghost line and a normal one count as one reason.
7. THE dashboard SHALL show the latest entry and its history, and THE keeper agent SHALL quote the summary as written.

