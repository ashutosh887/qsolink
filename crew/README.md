<div align="center">

# QSOLink Crew

**A Kiro Crew app that keeps the QSOLink HF gateway answering when the internet is down.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](../LICENSE)
[![Kiro Crew](https://img.shields.io/badge/Kiro%20Crew-0.13%2B-8b5cf6.svg)](https://kiro.dev/docs/crew/apps)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-339933.svg)](package.json)

[App page](https://qsolink.vercel.app/crew) · [Gateway](https://github.com/ashutosh887/qsolink) · [Live demo](https://qsolink.vercel.app/demo) · [Video](https://www.youtube.com/watch?v=lTUVzJzVmjY) · [Install](#install) · [How it works](#how-it-works) · [Configuration](#configuration) · [Verified](#verified)

<img src="docs/dashboard.png" alt="QSOLink Crew dashboard inside Kiro Crew, showing five messages and two ghost lines" width="860">

</div>

## What it does

[QSOLink](https://github.com/ashutosh887/qsolink/blob/main/README.md) links amateur radio operators on HF (no internet, 300-baud packet) to internet data. An operator sends one line, such as `WX:97035`, and gets one reply that fits a 256-byte budget and ends with the station callsign. The [app page](https://qsolink.vercel.app/crew) shows the app in action.

This app runs that gateway unattended inside [Kiro Crew](https://kiro.dev/docs/crew):

- A cron script reads `data/inbox/*.txt` every 60 seconds and sends each line to the gateway. It makes no model call. A poll stops starting requests when the time left cannot fit another one, so Crew never kills it mid-request. The remaining lines wait for the next poll.
- Replies go to `data/outbox/<stem>-<ms>.txt`, where `<stem>` is the inbox file name without `.txt` and `<ms>` is the inbox file's modification time in milliseconds. Keying a new line under the same name later gets a new reply file. Each exchange adds one row to `data/traffic.jsonl`.
- A dashboard page in Crew lists the traffic, the ghost lines and whether the last poll reached the gateway.
- When the gateway goes down, the first failed poll sends one Crew notification, and the first good poll after it sends one more to say it is back. The polls in between send nothing and end as skipped runs, so Crew does not auto-pause the cron after repeated failures. The lines stay in the inbox and every run retries them. The state is the file `data/gateway-down`.
- A second cron script, `net-log`, runs once an hour. It counts the traffic since its last entry and appends one entry to `data/net-log.jsonl`. It also writes a plain-text after-action summary to `data/net-log.txt`. The entry has messages per template, ghost lines and the ghost-line rate, reply bytes against the byte budget, cached weather replies and the top failure. Code computes every number, with no model call. The dashboard shows the latest entry.
- A keeper agent owns the goal "keep the gateway answering". It reads `data/status.json` and `data/net-log.txt` once an hour, reports what blocks the gateway and quotes the net-log numbers as written.

The gateway simulates the radio link. Nothing transmits on air. The inbox folder stands in for a TNC or radio mailbox.

## How it works

```mermaid
flowchart LR
  subgraph Crew["Kiro Crew gateway"]
    C1["cron poll-mailbox<br/>script, every 60 s"]
    C3["cron net-log<br/>script, hourly"]
    C2["cron keeper-check<br/>agent, hourly"]
    P["dashboard page<br/>ui/dist/index.mjs"]
    B["backend<br/>src/dashboard-server.mjs"]
  end
  I[("data/inbox/*.txt")]
  Q["QSOLink gateway<br/>POST /api/key"]
  O[("data/outbox/")]
  T[("data/traffic.jsonl<br/>data/status.json")]
  C1 -->|"scripts/poll.py runs src/poll.mjs"| I
  I -->|"one line per file"| Q
  Q -->|"reply or ghost line"| O
  Q --> T
  T --> B --> P
  T --> C3
  C3 --> L[("data/net-log.jsonl<br/>data/net-log.txt")]
  L --> B
  L --> C2
  T --> C2
  C1 -. "gateway down: notify" .-> N["Crew notification"]
```

Each inbox file holds one operator line, the first non-empty line of the file. The file name starts with the operator callsign (`W1AW.txt`, `W1AW-7_0930.txt`). After a reply, the poller moves the file to `data/inbox/done/`, so the same name can be used again. The reply for `W1AW.txt` is `data/outbox/W1AW-<ms>.txt`, and the `file` field of the traffic row names it. Pick the newest `W1AW-*.txt` in the outbox for the latest answer. Writing the next line to `W1AW.txt` before the poller has moved the first one overwrites it, so wait for the file to disappear from `data/inbox/`.

### Drill mode and Winlink export

These live in the gateway, not in this app. With `QSOLINK_DRILL=1` on the gateway, every reply carries the word `EXERCISE`: before ` KEY:` on a ghost line, before the callsign on any other reply. A drill ghost line still starts with `ERR:` and still ends with the callsign, so the poller classifies it as a ghost line, the traffic row and the dashboard are unchanged, and the net log counts it with the same failure reason as a live one (it drops `EXERCISE` and the trailing callsign before it groups). The Winlink-style message export is the gateway's `GET /api/export/winlink`, built from the gateway's mailbox. This app neither calls nor changes it.

Every failure is a ghost line that names the next line to key, and every reply ends with the station callsign (47 CFR 97.119(a)). The gateway enforces both. The poller writes its own ghost line in two cases: the line is longer than 300 characters, or the gateway refuses it with a 4xx status other than 429. That ghost line ends with `QSOLINK_CALLSIGN`.

Each exchange appends one row to `data/traffic.jsonl`:

```json
{"time":"2026-11-28T18:27:11.332Z","callsign":"K1ABC","template":"WX","bytes":31,"lineBytes":7,"ghost":"WX:97035","status":"ghost","file":"K1ABC.txt"}
```

| Field | Meaning |
| --- | --- |
| `time` | ISO 8601 UTC time the poller wrote the reply |
| `callsign` | operator callsign from the file name, or `UNKNOWN` |
| `template` | `WX`, `POS`, `EMAIL`, `MSG`, `HFAsk` or `UNKNOWN` |
| `bytes` | UTF-8 bytes of the reply |
| `lineBytes` | UTF-8 bytes of the operator line |
| `ghost` | next line to key when the reply is a failure, else `null` |
| `status` | `ok`, `ghost` (gateway sent `ERR:`) or `rejected` (poller refused the line) |
| `file` | outbox file name of the reply, `<inbox name without .txt>-<ms>.txt` |

### Net log

Each entry in `data/net-log.jsonl` covers the window from the previous entry's `to` to now (the first covers the last hour), so no row is counted twice and none is skipped. An hour with no traffic writes nothing.

| Field | Meaning |
| --- | --- |
| `from`, `to` | window, rows with `from <= time < to` |
| `total`, `byTemplate` | messages, and the count per template |
| `ok`, `ghosts`, `rejected` | answered, `ERR:` replies from the gateway, lines the poller refused. They add up to `total` |
| `ghostRatePct` | (`ghosts` + `rejected`) / `total`, percent, one decimal |
| `avgBytes`, `maxBytes`, `overBudget` | reply sizes, and replies over `budget` |
| `budget`, `budgetUsePct` | per-reply byte budget (see `QSOLINK_MODE` and `QSOLINK_BUDGET_BYTES` under Configuration), and total bytes / (`total` x `budget`) |
| `cached` | ok replies that start with `CACHED <age>:`, the NOAA outage replay |
| `failures`, `topFailure` | count per `ERR:` reason read from the outbox file, and the most frequent one |

The tests include a property test that the totals equal the sum of their parts for any mix of rows.

### Report from the gateway

The poller's `data/traffic.jsonl` is also the input to the gateway's `GET /api/report`, a markdown after-action report with lines per template, the ghost-line rate, Part 97 refusals and byte-budget fit. Point the gateway's `QSOLINK_TRAFFIC` at that file. The report is built by the gateway code in `src/report.ts`, not by Crew, and no Crew cron calls it.

### Design choices

- **Script cron.** An agent cron costs one model turn a minute. A `command` cron starts in an unrelated directory, and Crew refuses `${VAR:-default}` in it. A Python `script` cron runs inside the app bundle, finds the app folder from `__file__` and runs node. Crew also shows each run's status on its Schedule page.
- **Mailbox in `data/`.** `kirocrew app update` replaces the installed app folder and keeps `data/`, so the mailbox, the traffic log and the status file survive updates. The manifest lists `data` in `agentReadOnlyDirs`: agents can read it and cannot write it.
- **Signed backend.** The dashboard backend binds `127.0.0.1:$PORT` and answers only requests that carry a valid `X-KiroCrew-Proxy-V2` signature from the Crew gateway, checked against `KIROCREW_PROXY_SECRET`. With that variable unset, as under `npm run dashboard`, the backend skips the check. `/health` is the one unsigned route, as Crew requires.
- **Plain ESM, no dependencies, no build.** The page is a hand-written React component that imports `react` and `@kirocrew/app-sdk` through the Crew host import map.

## Install

You need Kiro Crew 0.13.0 or later and Node 22.18 or later. The app lives in the `crew/` folder of the QSOLink repo. From a checkout, start the gateway so the app has something to poll:

```sh
npm start        # QSOLink gateway on http://localhost:8787
```

Install the app from the `crew/` folder, then enable it. A local path works, and so does the git URL with `--subdirectory` (`kirocrew app install --help` lists the flag):

```sh
kirocrew app install ./crew
kirocrew app install https://github.com/ashutosh887/qsolink.git --subdirectory crew
kirocrew app enable qsolink-crew
```

Crew blocks third-party app code until you trust the app. Trust it from the App Store prompt in the dashboard, or set `agent.apps_allow_third_party` to `true` on a gateway you control. The app appears in the sidebar as **QSOLink**.

To try it, put a line in the mailbox. The installed folder is `~/.kiro/crew/apps/qsolink-crew` (or `$KIROCREW_HOME/apps/qsolink-crew`):

```sh
mkdir -p ~/.kiro/crew/apps/qsolink-crew/data/inbox
echo "WX:97035" > ~/.kiro/crew/apps/qsolink-crew/data/inbox/W1AW.txt
```

The next poll answers it. To run a poll now, find the id of `qsolink-crew/poll-mailbox` with `kirocrew cron list`, then run `kirocrew cron trigger <job id>`.

### Run without Crew

```sh
cd crew
cp .env.example .env
mkdir -p data/inbox
echo "WX:97035" > data/inbox/W1AW.txt
sleep 1          # the poller skips files younger than 1 s
npm run poll     # one pass; exit code 1 if the gateway is unreachable, rate limited or failing
npm run dashboard   # http://127.0.0.1:8790
npm test
```

To poll from system cron instead, use `* * * * * cd /path/to/qsolink/crew && npm run poll`.

## Configuration

Set these in `.env` in the app folder (`src/poll.mjs` and the npm scripts read it) or in the environment.

| Variable | Default | Use |
| --- | --- | --- |
| `QSOLINK_URL` | `http://localhost:8787` | Gateway base URL. Requests go to `<url>/api/key`. |
| `QSOLINK_CALLSIGN` | `N0CALL` | Callsign on ghost lines the poller writes itself. |
| `QSOLINK_MAX_PER_RUN` | `10` | Files handled per run. The gateway allows 20 requests a minute. |
| `QSOLINK_TIMEOUT_MS` | `150000` | Per-request timeout. The gateway's agent can take up to 120 s. |
| `QSOLINK_POLL_BUDGET_MS` | `160000` | Time one poll may run. The poller starts a request only if `QSOLINK_TIMEOUT_MS` still fits before this deadline, and leaves the other lines in the inbox for the next run. The cron script kills a poll at 170 s, so keep this below that. With the defaults, the first request of a poll always starts and a second starts only if the first took 10 s or less. |
| `QSOLINK_MODE` | `hf300` | Gateway byte-budget mode the net log measures replies against: `hf300` is 256 bytes, `hf1200` 1024, `vara` 4096. The table mirrors `BUDGETS` in `src/budget.ts`, and a test fails if they differ. An unknown value gives `hf300`. |
| `QSOLINK_BUDGET_BYTES` | unset | Optional. A byte budget that overrides the `QSOLINK_MODE` value. |
| `INBOX_DIR`, `OUTBOX_DIR`, `DATA_DIR` | `data/inbox`, `data/outbox`, `data` | Mailbox and data folders. |
| `PORT` | `8790` | Port for `npm run dashboard`. Crew sets its own. |

The app needs no secrets. `KIRO_API_KEY` and `APRS_FI_KEY` belong to the gateway's environment.

## Manifest

`app.json` uses fields from the [manifest reference](https://kiro.dev/docs/crew/apps/manifest) and the [App Kit manifest reference](https://github.com/kirodotdev/KiroCrew/blob/main/docs/app-kit/manifest-reference.md).

| Field | Use here |
| --- | --- |
| `name`, `version`, `displayName`, `description`, `author`, `license`, `tags`, `repo`, `highlights`, `minKiroCrewVersion` | Listing metadata. |
| `iconPath`, `screenshots`, `ui.pages[].iconUrl` | App icon, the QSOLink ghost, and two dashboard screenshots. Installed apps show the `iconUrl` image. `icon` also names the Lucide icon `Ghost`. |
| `agents`, `skills` | `agents/gateway-keeper.json`, `skills/poll-mailbox` and `skills/net-log`. |
| `crons` | `poll-mailbox`: script `scripts/poll.py:run` every 60 s. `net-log`: script `scripts/net-log.py:run` every hour. `keeper-check`: agent `gateway-keeper` every hour. |
| `backend` | `src/dashboard-server.mjs`, type `node`, health check `/health`. |
| `ui` | One page at `/apps/qsolink-crew`, entry `dist/index.mjs` (relative to `ui/`). |
| `permissions` | `api` for the app's own backend route, `storage`, `cron`, `network`. |
| `agentReadOnlyDirs` | `data`, so agents read the mailbox and logs and never write them. |
| `dependencies`, `platform` | Needs `node`. Runs on macOS and Linux. |

## Project structure

```
app.json                    Crew manifest
agents/gateway-keeper.json  goal-owner agent
skills/poll-mailbox/        skill describing the mailbox
skills/net-log/             skill describing the hourly net log
scripts/poll.py             cron script: runs the poll, notifies when the gateway is down
scripts/net-log.py          cron script: writes the hourly net log
src/poll.mjs                poll entry point
src/poller.mjs              poll logic and gateway call
src/traffic.mjs             traffic row format, parsing and summary
src/netlog.mjs              net-log counts, summary text and window logic
src/net-log-run.mjs         net-log entry point
src/dashboard-server.mjs    dashboard backend
src/proxy-auth.mjs          Crew proxy signature check
ui/dist/index.mjs           dashboard page for Crew
ui/index.html, standalone.mjs  plain page for use outside Crew
test/                       node:test files, one per module
data/                       runtime mailbox, traffic log, status (created at run time, not committed)
```

## Verified

On 28 and 29 November 2026 I checked the app against a Kiro Crew 0.13.1 gateway (installed from the signed release into a throwaway data home) and a local QSOLink gateway:

- 53 tests pass (`npm test` in `crew/`). The poller tests use a fake gateway and a fake clock.
- The app installed, enabled and registered both crons, the `gateway-keeper` agent and the backend. `kirocrew cron list` shows `qsolink-crew/poll-mailbox` every 1m and `qsolink-crew/keeper-check` every 1h. The page mounted in the Crew sidebar with the app icon.
- A triggered `poll-mailbox` run answered `WX`, `POS`, `HFAsk` and `EMAIL` lines. Bad lines produced ghost lines (`ERR:BAD ZIP KEY:WX:97035 N0CALL`). The run wrote rows, outbox files and `status.json`.
- With `QSOLINK_POLL_BUDGET_MS` set below one request timeout, a poll against the live gateway started no request, left the line in the inbox and reported `1 pending: no time left for another request`.
- With the gateway stopped, the run failed with `ECONNREFUSED`, the line stayed in the inbox, Crew raised a notification and the page showed the red state in `docs/dashboard-down.png`. After the gateway restarted, the next run answered the waiting line.
- The backend returned 401 to an unsigned request, 200 through the Crew proxy and 200 on `/health`.

<div align="center">
<img src="docs/dashboard-down.png" alt="The same page when the gateway is down: red badge, one line waiting" width="640">
</div>

A second Crew gateway on its own `KIROCREW_HOME` does not write agent specs into the shared `~/.kiro/agents`, so it registers 0 of 1 agents. To test the app on a throwaway gateway, give it its own agents folder too: `KIROCREW_HOME=/tmp/kc-test KIRO_HOME=/tmp/kc-test/kiro kirocrew gateway`. A normal install on the default data home needs no extra step.

On 29 November 2026 I also ran one full pass on a throwaway Crew home (port 5499, gateway on port 8791, kiro-cli 3.7.1 signed in):

- `poll-mailbox` triggered with three inbox lines. It answered `WX:97035` (102 bytes, ok) and `HFAsk:what is a dipole` (256 bytes, ok), and wrote the ghost line `ERR:BAD ZIP KEY:WX:97035 N0CALL` for `WX:9703`. `status.json` read `ok: true, processed: 3, pending: 0`. Later scheduled polls found an empty inbox and skipped.
- `keeper-check` triggered. The first run failed to do its job: the agent starts in an empty working folder, so it looked for `data/status.json` there and reported the status as unknown. That was a bug in the cron message and agent prompt, which said only "the qsolink-crew app folder". Both now name `~/.kiro/crew/apps/qsolink-crew/data/status.json`, with `$KIROCREW_HOME/apps/qsolink-crew` for a custom data home, and `test/manifest.test.mjs` checks it.
- The second run read the file and replied: "Gateway is up (http://localhost:8791), the status is 1 minute old, and 0 lines are pending." It took 211 s.
- Not run: the manifest's default path on a default Crew home. The test home was outside `~/.kiro/crew`, so I put the test path in the cron message with `kirocrew cron update`. The keeper-down branch was not triggered.

On 29 November 2026 I ran the net log locally, without Crew, against a gateway on a spare port with its NOAA access cut off (an unreachable proxy), so weather lines came back from the forecast cache as `CACHED`. The poller answered seven lines. `node src/net-log-run.mjs` wrote one entry: 7 messages (WX 6, HFAsk 1), 5 answered and 2 ghost lines, ghost-line rate 28.6%, average reply 99 bytes, 38.8% of the 256-byte budget, 5 cached weather replies and top failure NO SOURCE. An earlier batch of five ghost lines made the first entry's window; the second run's window started at the first one's `to` and counted only the new seven. `/api/net-log` returned the entry. Not run in that pass: the `net-log` cron inside a Crew gateway, and the `keeper-check` turn that quotes `net-log.txt`.

On 30 November 2026 I ran the app inside a live Crew 0.13.1 gateway (throwaway home, port 5499) against a QSOLink gateway on port 8787, using only `kirocrew cron trigger`, Crew's notification file and cron history, and the dashboard proxy:

- `poll-mailbox` answered three inbox lines (one weather reply, one bad-ZIP ghost line, one dropped-link ghost line) and wrote the outbox files, three traffic rows and `status.json`.
- With the QSOLink gateway stopped, three polls produced one Crew notification and three skipped runs. The cron was not auto-paused. After the gateway restarted, the next poll answered the waiting line and sent one recovery notification. The notification file held exactly two lines.
- The `net-log` cron wrote `net-log.jsonl` and `net-log.txt` (4 messages, ghost-line rate 50%, 29.9% of the 256-byte budget). A second trigger with no new traffic was skipped.
- The dashboard page loaded through the Crew proxy and showed the traffic table and the net-log tiles.
- The `keeper-check` agent turn ran in the live gateway. With the test path in the cron message it read `status.json` and `net-log.txt` and answered with the pending count (0) and the net-log's ghost-line rate (0%) and top failure (none), quoted as written. Before the path was set, it looked under `~/.kiro/crew` and reported the status as unknown, because the agent cannot read `$KIROCREW_HOME`.

Commands, times and outputs are in [docs/live-runs.md](https://github.com/ashutosh887/qsolink/blob/main/docs/live-runs.md).

Still not run: a default Crew home with the manifest's default paths, and the keeper-down branch.

## Related

- [QSOLink gateway](https://github.com/ashutosh887/qsolink/blob/main/README.md) is the gateway this app polls. Live page: [qsolink.vercel.app](https://qsolink.vercel.app). App page: [qsolink.vercel.app/crew](https://qsolink.vercel.app/crew).
- [Spec](../.kiro/specs/keep-gateway-answering/requirements.md) (five properties, KG-1 to KG-5) and [steering](../.kiro/steering/crew-product.md) for this app.

## Licence

MIT. The [LICENSE](../LICENSE) at the repo root covers this folder.
