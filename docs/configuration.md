# Configuration

Copy `.env.example` to `.env`. Nothing in it is committed.

| Variable | Purpose |
| --- | --- |
| `QSOLINK_CALLSIGN` | Station callsign that ends every reply. Default `N0CALL`. Use your own licensed callsign. |
| `QSOLINK_AGENT` | `direct` answers from the data sources with no model. `kiro` runs one headless Kiro turn per line. |
| `KIRO_API_KEY` | Lets `kiro-cli` run without an interactive login, such as in CI. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. Without it the gateway answers `POS:` with `ERR:NO SOURCE APRS KEY NOT SET` and a `KEY:` line. The public demo has a key set. Use follows the aprs.fi API terms: credit aprs.fi in each reply (`data: aprs.fi`), send User-Agent `qsolink/1.0`, look up only when an operator keys a `POS:` line, and call over https. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_HOST` | Address the server binds to. Default `127.0.0.1`, because the report and the export hold other people's traffic. |
| `QSOLINK_MODE` | Mode: `hf300` (256 bytes, 300 baud, default), `hf1200` (1024 bytes) or `vara` (4096 bytes). It sets the byte budget and the baud rate of the link model. An unknown value is logged once and the default is used. |
| `QSOLINK_DROP_RATE`, `QSOLINK_FADE_RATE` | Link-model losses, 0 to 1. Defaults 0.05 and 0.08. |
| `QSOLINK_SMTP_HOST`, `QSOLINK_SMTP_PORT` | SMTP server for `EMAIL:`, such as MailHog on 127.0.0.1 port 1025 (the default port). Unset: EMAIL is acknowledged only. |
| `QSOLINK_MAILBOX` | JSON-lines file for `MSG:`, such as `data/mailbox.jsonl`. Each message gets an id (`M1`, `M2`, ...) that is never reused, even after a line is removed: the highest number issued is kept in a sidecar file next to it, `<mailbox>.seq` (for example `data/mailbox.jsonl.seq`), which is git-ignored with `*.seq`. Back it up with the mailbox. Unset: MSG is acknowledged only. `GET /api/report` also reads it. |
| `QSOLINK_TRAFFIC` | JSON-lines traffic log that `GET /api/report` reads. Default `data/traffic.jsonl`. |
| `QSOLINK_WX_CACHE` | Optional JSON file that keeps the last good forecast per ZIP across restarts. The in-memory cache works without it. |
| `QSOLINK_HOOK_LOG` | Optional file. Each hook decision is appended as one JSON line. |
| `QSOLINK_TRANSPORT` | Unset: the link model only. `kiss`: also send each signed reply to a TNC over KISS. Needs a licensed `QSOLINK_CALLSIGN`. See [kiss-transport.md](kiss-transport.md). |
| `QSOLINK_KISS_HOST`, `QSOLINK_KISS_PORT` | TNC address for the KISS transport. Defaults 127.0.0.1 and 8001. |
| `QSOLINK_KISS_TOKEN` | Bearer token that lets a non-loopback client key the transmitter through the HTTP server. Unset: loopback clients only. |
| `ADAPTION_API_KEY`, `QSOLINK_ADAPTION` | Model steps run only when the key is set and `QSOLINK_ADAPTION=1`. See [model-steps.md](model-steps.md). |
| `QSOLINK_ADAPTION_PER_IP_HOUR` | Model-step requests one IP may make per hour. Default 3. |
| `QSOLINK_ADAPTION_GLOBAL_HOUR` | Model-step requests one server process allows per hour. Default 30. |
| `QSOLINK_ADAPTION_DAILY` | Model-step requests one server process allows per 24 hours. Default 100. |
| `QSOLINK_SQUEEZE_MODEL` | Squeeze model. Unset: `glm-5.3-flash`. `gemma`: hosted `gemma-4-31b-it`. Any other value is used as a model id. |
| `QSOLINK_MODEL_DEADLINE_MS` | Longest one request may spend in model steps. Default 20000. At the deadline the running call is aborted and the model-free reply goes out. |
| `QSOLINK_DRILL` | `1` or `true`: exercise mode. Replies and stored messages are marked `EXERCISE`. See [drill-mode.md](drill-mode.md). |
| `QSOLINK_EXPORT_TOKEN` | Bearer token for the Winlink export and `GET /api/report`. Unset: only a direct loopback client may use them. Never served on Vercel. See [winlink-export.md](winlink-export.md). |
| `QSOLINK_HOME` | Path to a checkout. The installed power's `mcp.json` uses it to start the servers in `mcp/`. See [kiro-power.md](kiro-power.md). |
| `QSOLINK_BUDGET_BYTES` | Byte budget the Crew net log counts against. Default 256, the `hf300` value. |
| `QSOLINK_URL` | Crew poller: gateway address. Default `http://localhost:8787`. |
| `DATA_DIR`, `INBOX_DIR`, `OUTBOX_DIR` | Crew: data folder, inbox and outbox. Defaults `data`, `data/inbox` and `data/outbox` under the app. |
| `QSOLINK_MAX_PER_RUN` | Crew poller: lines handled per run. Default 10. |
| `QSOLINK_POLL_BUDGET_MS` | Crew poller: time budget for one run. Default 160000. |
| `QSOLINK_TIMEOUT_MS` | Crew poller: time allowed for one gateway call. Default 150000. |
| `KIROCREW_PROXY_SECRET` | Crew dashboard: when set, it answers only requests the Crew gateway signed. Set by Crew. |
| `QSOLINK_OUTBOX`, `QSOLINK_REQUEST` | Set by the gateway for one headless Kiro turn. Do not set. |
| `VERCEL` | Set by Vercel. The gateway then ignores the KISS transport and refuses the export. |

The server accepts 20 lines a minute per IP.

## Byte budgets

All budgets live in one table in `src/budget.ts`. The 256-byte figure is QSOLink's setting for 300-baud packet. No protocol sets it.

## Email and mailbox

To deliver EMAIL to a local MailHog and keep MSG in a mailbox file:

```sh
docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog
QSOLINK_SMTP_HOST=127.0.0.1 QSOLINK_MAILBOX=data/mailbox.jsonl \
  node --experimental-strip-types src/cli.ts "EMAIL:ops@example.org:ALL SAFE:AT SHELTER B" --direct
```

The reply is `SENT EMAIL TO ops@example.org N0CALL`, and the message is at `http://localhost:8025`. No real mail is sent.

## Kiro agent

Set `QSOLINK_AGENT=kiro`. Each line then runs one headless turn:

```sh
kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "<line>"
```

## Hook log

`QSOLINK_HOOK_LOG=<file>` appends every hook decision as one JSON line. The runtime agent `.kiro/agents/qsolink.json` carries three hooks:

| Hook | Trigger | What it does |
| --- | --- | --- |
| Template check | `UserPromptSubmit` | Parses the line and adds `PARSED` or `MALFORMED`, the byte budget and `CALLSIGN=` to the agent's context. It cannot block, because Kiro CLI V3 does not let this trigger block. |
| Byte budget | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply is over the budget. |
| Part 97 check | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply has no callsign or has business content. |

`.kiro/agents/qsolink-redteam.json` is told to break these rules. In the recorded run its first `send_reply` carried 1547 bytes against a 256-byte budget, the budget hook exited 2, and the agent resent 187 bytes. The run shows the hooks hold when the model does not follow the rules. It does not show the model would break them unprompted. Transcripts are in [live-runs.md](live-runs.md).

Keep real values out of the repo. The Crew app needs no secrets of its own.
