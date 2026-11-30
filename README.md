<div align="center">

<img src="site/public/favicon.svg" width="56" height="56" alt="">

# QSOLink

**Ask the internet from HF radio with no internet. Key one line, get one signed reply that fits a 300-baud link.**

[![ci](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml/badge.svg)](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-blue.svg)
![tests](https://img.shields.io/badge/tests-476%20pass-brightgreen.svg)
![properties](https://img.shields.io/badge/properties-49-informational.svg)
![built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7c3aed.svg)

[Site](https://qsolink.vercel.app) · [Try it](https://qsolink.vercel.app/demo) · [Video](https://www.youtube.com/watch?v=lTUVzJzVmjY) · [Blog](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4) · [Built with Kiro](#built-with-kiro) · [Docs](#docs)

<br>

[![A recorded exchange where a slip gets a ghost line and the corrected line is queued](docs/demo.gif)](https://qsolink.vercel.app/demo)

[Watch the 2:50 video on YouTube](https://www.youtube.com/watch?v=lTUVzJzVmjY) · [Read what building it taught me about Kiro](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4)

</div>

## What it is

QSOLink is a gateway between amateur radio operators on HF and internet data. The operator has no internet and a 300-baud packet link. They key one line in a fixed template, and the gateway sends back one reply that fits the per-mode byte budget (256 bytes at 300 baud by default) and ends with the station callsign. A round trip over HF takes minutes, so the agent gets one turn and one reply, and cannot ask "what did you mean?". Every failure returns a ghost line that names the exact next line to key.

It is for operators on emergency nets and in internet-down situations: ARES and RACES volunteers, shelter and EOC stations, and anyone on HF who needs a forecast, a station position, a short fact or a message passed along when cell towers and broadband are gone. It is not an email service for hams who have internet, and it is not a way to carry regular traffic that other radio services could carry.

366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026). When cell towers and broadband go down, HF radio still reaches them. After Hurricane Helene in September 2024, the FCC's status report of 2 October 2024 counted 38.3% of cell sites out of service across the affected North Carolina counties. In Buncombe County, which holds Asheville, 195 of 347 cell sites (56.2%) were out, and 654,220 cable and wireline subscribers had lost telephone, TV or internet service across the disaster area ([FCC Communications Status Report, 2 Oct 2024](https://docs.fcc.gov/public/attachments/DOC-406099A1.pdf)). On a link like that, a wasted exchange is expensive. A reply that overruns the budget gets cut in transit. A reply with no callsign breaks 47 CFR 97.119(a). A typo that earns a "please repeat" costs minutes. QSOLink puts those three failures under code that checks every reply, and turns every other failure into a line the operator can key at once.

## Example exchanges

A slip in the separator gets a ghost line that carries the corrected line:

```text
> MSG N4HUR:BRIDGE ON ROUTE 9 OUT
< ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT N0CALL
```

A forecast:

```text
> WX:97035
< Overnight: Slight Chance Light Rain, 44F, wind 5 mph NE Sunday: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL
```

An emergency radiogram, with the ICS-213 form and a precedence:

```text
> MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213
< QUEUED MSG TO W1AW ICS213 EMERGENCY N0CALL
```

A refusal. Business traffic gets no `KEY:`, because no corrected line would be legal:

```text
> EMAIL:a@b.org:INVOICE:PAY MY INVOICE
< ERR:PART97:NO BUSINESS TRAFFIC N0CALL
```

More examples, including a reply in Tagalog and a source that is down, are in [docs/templates.md](docs/templates.md#more-example-exchanges). `N0CALL` is the default placeholder callsign. Set `QSOLINK_CALLSIGN` to your own.

## Try it

Open the [radio room](https://qsolink.vercel.app/demo). There is no login. It sends each line to the live gateway and shows the reply on a 300-baud link model with fades and drops. Answers use live NOAA and Wikipedia data. Key these three lines:

- `WX:97035` for a live forecast and alerts
- `wx:97035` for a slip, answered with a ghost line and a Use button
- `POS:W1AW` for a live position from aprs.fi

The room also has a line builder, four missions, a disaster-day script, full screen and opt-in Bell 103 sound. [docs/console.md](docs/console.md) describes each part. The [2:50 video](https://www.youtube.com/watch?v=lTUVzJzVmjY) walks through the radio room, the hooks, Part 97, the specs, the results and the Crew app.

## Built with Kiro

Kiro built QSOLink and runs it. Each operator line is one headless `kiro-cli` turn, and hooks block a reply that is over budget or unsigned before it goes out. Everything lives in [`.kiro/`](.kiro/), and the [Kiro page](https://qsolink.vercel.app/kiro) shows the same parts.

| Kiro feature | Where | What it does | Evidence |
| --- | --- | --- | --- |
| Specs | [`.kiro/specs/`](.kiro/specs/) | Four specs with EARS requirements, designs and tasks. They name 49 correctness properties, each a fast-check test. | The first run of MS-7 found that `QSOLINK_SQUEEZE_MODEL=toString` returned a function from the alias table. |
| Runtime hooks | [`.kiro/agents/qsolink.json`](.kiro/agents/qsolink.json) | A template check on `UserPromptSubmit`. A byte-budget hook and a Part 97 hook on `PreToolUse` for `@reply/send_reply`, which exit 2 to block. | The red-team agent's 1547-byte reply was blocked and it resent 187 bytes ([live runs](docs/live-runs.md)). |
| Development hooks | [`.kiro/hooks/`](.kiro/hooks/) | Seven `PostFileSave` hooks run the matching test file. One more replays the proof set on save. | The dictionary save hook fired in kiro-cli 3.7.1 in the same turn as the edit. |
| Custom agents | [`.kiro/agents/`](.kiro/agents/) | `qsolink` answers lines, `qsolink-redteam` tests the hooks, `part97-reviewer` reviews a diff and `gateway-keeper` runs in Crew. | The reviewer ended `VERDICT: FAIL` on a scratch file with a business pitch and no callsign. |
| Steering | [`.kiro/steering/`](.kiro/steering/) | Nine files: four always, three by file match, one auto and one manual. | The runtime agent runs in a clean per-call workspace, and its session log lists only `part97.md` and `product.md`. |
| MCP servers | [`mcp/`](mcp/) | NOAA (`get_weather`), aprs.fi (`get_position`) and reply (`send_reply`, `send_email`, `store_message`). `send_reply` is the agent's only way to answer. | All three connected from the installed power ([kiro-power.md](docs/kiro-power.md)). |
| Power | [`powers/`](powers/) | An Agent Plugins 1.0.0 power with two skills and the three servers. | `kiro-cli powers install ./powers` installed it and a headless session loaded its skills. |
| Skills | [`.kiro/skills/add-template/`](.kiro/skills/add-template/SKILL.md) | The steps for adding a sixth template without breaking the parser, budget, Part 97 check, spec, tests or dictionary. | The steps are taken from the code they touch. |
| Crew app | [`crew/`](crew/) | Polls every 60 seconds, notifies once when the gateway goes down and once when it recovers, writes an hourly net log and runs an hourly keeper agent. | A live Crew 0.13.1 run on 30 Nov 2026 gave one down notice for three failed polls and one recovery notice. |
| Headless CLI | [`src/agents.ts`](src/agents.ts) | One `kiro-cli chat --v3 --no-interactive --agent qsolink` turn per line, with `--trust-tools=@noaa,@aprs,@reply`. | The first live run caught three problems the unit tests could not. A `live` CI job runs a real line and the red-team line. |
| Property-based tests | [`test/`](test/) | fast-check for the parser, budget, dictionary, ghost lines, model-step checks, drill marking, the Winlink format and KISS framing. | 476 tests pass. Fuzz tests found six bugs, all fixed. |

The full detail, with the steering table, the review fixes and the Vercel regression, is in [docs/kiro.md](docs/kiro.md). What the live runs taught me about Kiro, with the error text and each fix, is in the blog post [What I learned about Kiro by making it answer ham radio in one 256-byte turn](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4).

## How it works

```mermaid
flowchart LR
  Op[Operator] -->|one line| Link[300-baud link]
  Link --> Parse["templates.ts parser"]
  Parse -->|malformed| Ghost[Ghost line]
  Parse -->|valid| Biz{"Business traffic?"}
  Biz -->|yes| Refuse["ERR:PART97 refusal"]
  Biz -->|no| Agent["Agent: direct or Kiro"]
  Agent --> Steps["Optional model steps"]
  Steps --> Check["Budget and Part 97 checks"]
  Check -->|pass| Reply[Signed reply]
  Check -->|fail| Ghost
  Reply --> Link
  Ghost --> Link
  Refuse --> Link
```

One line through the Kiro agent is drawn step by step in [docs/kiro.md](docs/kiro.md#one-line-through-the-kiro-agent).

The steps:

1. The link model delays and may damage the uplink. A line the link drops or cuts gets a ghost line that names the same line to key again.
2. `src/templates.ts` parses the line. It is plain code. The model never decides whether a line is valid.
3. A malformed line gets one ghost line. Its `KEY:` is the operator's own line repaired when the slip is mechanical, otherwise the template example.
4. `src/part97.ts` refuses business traffic before the agent runs.
5. The agent fetches the answer. The direct agent calls NOAA, aprs.fi and Wikipedia itself. The Kiro agent can answer only through the `send_reply` MCP tool.
6. Optional model steps may translate or shorten the text. Each output passes a code check first. A failed check sends the model-free reply.
7. The gateway applies the budget and Part 97 checks in code. Every reply is one line, within budget and signed, whichever agent answered. Over-budget text is cut at a UTF-8 boundary and marked `…TX CUT`.
8. The link model carries the reply back. A reply cut on the link is replaced by `ERR:TX CUT KEY:<line>`. A reply lost on the link gets `ERR:LINK DROPPED KEY:<line>`.

The server accepts 20 lines a minute per IP.

## Results

`npm run proof` replays 200 requests, 30 of them malformed on purpose, as operator sessions of up to 3 round trips over a 300-baud link model (5% drop rate, per-byte fade of 0.000325). The baseline sends the raw source text with no budget, no callsign and no ghost lines. QSOLink runs with a stub agent in place of the model, so the run is offline and repeatable. Values are the mean and sample standard deviation over 5 seeded runs (seeds 1 to 5), from `proof/results.json`.

| Measure | Baseline | QSOLink |
| --- | --- | --- |
| Requests answered within 3 round trips | 67.6% ± 0.4% | 98.8% ± 0.6% |
| Well-formed requests answered | 79.5% ± 0.5% | 99.5% ± 0.3% |
| Malformed requests answered | 0.0% ± 0.0% | 94.7% ± 3.0% |
| Round trips per answered request | 1.2 ± 0.0 | 1.3 ± 0.0 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.4 ± 0.2 |
| Bytes on air per request | 201.1 ± 4.7 | 288.8 ± 3.4 |
| Replies within 256 bytes | 72.3% ± 0.9% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Largest reply (bytes) | 432 | 256 |

QSOLink spends more airtime because it answers requests the baseline leaves unanswered, and it signs every reply.

Per-template results, ghost-line quality and the model-step runs are in [docs/results.md](docs/results.md) and [proof/results.md](proof/results.md).

## Features

- [Templates and radiogram modifiers](docs/templates.md#the-five-templates): `WX`, `POS`, `EMAIL`, `MSG` and `HFAsk`, with ARRL precedences and the ICS-213 form on `MSG` and `EMAIL`.
- [Reply language](docs/templates.md#reply-language): `LANG:` asks for the reply in Tagalog, Bahasa Indonesia, Bahasa Melayu, Vietnamese, Thai or Spanish.
- [Ghost lines](docs/templates.md#ghost-lines): every failure names the exact line to key next, the operator's own line repaired when the slip is mechanical.
- [Byte budgets](docs/templates.md#byte-budgets): 256, 1024 and 4096 bytes for `hf300`, `hf1200` and `vara`, in one table in `src/budget.ts`.
- [Weather outage replay](docs/outage-replay.md): the last good forecast per ZIP, marked `CACHED <age>` when NOAA is down.
- [FCC Part 97](docs/part97.md): every reply signed, and business traffic refused, also when hidden in base64, hex, URL encoding or ROT13.
- [Drill mode](docs/drill-mode.md): `QSOLINK_DRILL=1` marks every reply and stored or sent message `EXERCISE`.
- [Winlink export](docs/winlink-export.md): the MSG mailbox as Winlink B2F messages.
- [After-action report](docs/api.md#get-apireport): a markdown report from the traffic log.
- [KISS transport](docs/kiss-transport.md): each signed reply as an AX.25 UI frame to a TNC such as Direwolf. Opt-in.
- [Model steps](docs/model-steps.md): optional translate, squeeze, free-text and claim-check steps, each output checked in code, under caps.
- [Dictionary](docs/dictionary.md): the published plain-substitution table, 99 entries.
- [Crew app](#kiro-crew-app): keeps the gateway answering unattended.

## Kiro Crew app

[`crew/`](https://github.com/ashutosh887/qsolink/tree/main/crew) is a Kiro Crew app, kept in this repository, that runs the gateway unattended. Its full documentation is [crew/README.md](crew/README.md).

```mermaid
flowchart LR
  Inbox["data/inbox/*.txt"] -->|"cron, every 60 s"| Poll[poll-mailbox script]
  Poll -->|one line each| GW["QSOLink gateway /api/key"]
  GW -->|reply or ghost line| Poll
  Poll --> Out["data/outbox/"]
  Poll --> Traffic["data/traffic.jsonl"]
  Poll -->|gateway down, once| Notify[Crew notification]
  Traffic -->|cron, every hour| NetLog[net-log script]
  NetLog --> NLJ["data/net-log.jsonl and net-log.txt"]
  Traffic --> Dash[Dashboard page]
  NLJ --> Dash
  NLJ --> Keeper["gateway-keeper agent, hourly"]
  Poll --> Status["data/status.json"]
  Status --> Keeper
```

- **Poll.** A cron script reads one operator line per inbox file every 60 seconds and sends it to the gateway. It makes no model call. A poll stops starting requests when the time left cannot fit another one, so Crew never kills it mid-request. The poller moves a handled file to `data/inbox/done/`. The reply goes to `data/outbox/<stem>-<ms>.txt`, and each exchange adds one row to `data/traffic.jsonl`.
- **Notify.** When the gateway goes down, the first failed poll sends one Crew notification, and the first good poll after it sends one to say it is back. Polls in between end as skipped runs, so Crew does not auto-pause the cron.
- **Net log.** A second cron runs once an hour. It counts the traffic since its last entry and appends one entry to `data/net-log.jsonl` (messages per template, ghost lines and the ghost-line rate, reply bytes against the byte budget, cached weather replies, the top failure). It also writes a plain-text after-action summary to `data/net-log.txt`. Code computes every number.
- **Dashboard.** A page in Crew lists the traffic, the ghost lines, the last poll status and the latest net-log entry.
- **Keeper.** The `gateway-keeper` agent reads `data/status.json` and `data/net-log.txt` once an hour, reports what blocks the gateway and quotes the net-log numbers as written.

Install, with the gateway running (`npm start`). You need Kiro Crew 0.13.0 or later:

```sh
kirocrew app install ./crew
kirocrew app install https://github.com/ashutosh887/qsolink.git --subdirectory crew
kirocrew app enable qsolink-crew
```

The first form installs from a checkout and the second from the repository. Crew blocks third-party app code until you trust the app, in the App Store prompt or with `kirocrew config set agent.apps_allow_third_party true` on a gateway you control. To try it, put a line in the mailbox:

```sh
mkdir -p ~/.kiro/crew/apps/qsolink-crew/data/inbox
echo "WX:97035" > ~/.kiro/crew/apps/qsolink-crew/data/inbox/W1AW.txt
```

The next poll answers it. Without Crew, run `cd crew && npm run poll` and `npm run dashboard`, then open `http://127.0.0.1:8790`.

**Tests.** The app has 53 of the 476 tests (`node --test crew/test/*.test.mjs`), including a property test that the net-log totals equal the sum of their parts.

**Live run, 30 Nov 2026.** On a Kiro Crew 0.13.1 gateway (throwaway home), driven only through `kirocrew cron trigger`, Crew's notification file and cron history, and the dashboard proxy:

- `poll-mailbox` answered three inbox lines: one weather reply (119 bytes), one bad-ZIP ghost line and one dropped-link ghost line. It wrote the outbox files, three traffic rows and `status.json`.
- With the QSOLink gateway stopped, three polls produced one Crew notification and three skipped runs, and the cron was not auto-paused. After the restart, the next poll answered the waiting line and sent one recovery notification. The notification file held exactly two lines.
- The `net-log` cron wrote `net-log.jsonl` and `net-log.txt` (4 messages, ghost-line rate 50%, 29.9% of the 256-byte budget). A second trigger with no new traffic was skipped.
- The dashboard loaded through the Crew proxy and showed the traffic table and the net-log tiles.

Earlier, on 29 Nov 2026, `keeper-check` ran twice. The first run failed because the agent starts in an empty folder and the cron message did not give the data path. The message and prompt now name `~/.kiro/crew/apps/qsolink-crew/data/status.json`, and `crew/test/manifest.test.mjs` checks it. The second run read the file and reported the gateway up with 0 lines pending. Commands, times and output are in [docs/live-runs.md](docs/live-runs.md). On 30 Nov 2026 the `keeper-check` turn ran inside the live Crew gateway, read `status.json` and `net-log.txt`, and answered "Gateway is up, with 0 lines pending. Net log says: ghost-line rate 0%, top failure: none.", both numbers as written in the file. The [Crew page](https://qsolink.vercel.app/crew) shows the dashboard.

## Quick start

You need Node 22.18 or newer. Node runs the gateway's TypeScript with type stripping, so the gateway has no build step and no runtime dependencies.

```sh
git clone https://github.com/ashutosh887/qsolink.git
cd qsolink
npm install
npm run setup:data     # Census ZIP-to-coordinates file, into data/
npm run build:site     # builds the six pages into site/dist
cp .env.example .env   # set QSOLINK_CALLSIGN to your callsign
npm start              # http://localhost:8787
```

Send one line from the command line:

```sh
node --experimental-strip-types src/cli.ts "WX:97035" --direct
```

The CLI prints the reply, then the uplink time, the downlink time and the reply size. `--direct` answers from the data sources with no model.

To deliver EMAIL to a local MailHog and keep MSG in a mailbox file:

```sh
docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog
QSOLINK_SMTP_HOST=127.0.0.1 QSOLINK_MAILBOX=data/mailbox.jsonl \
  node --experimental-strip-types src/cli.ts "EMAIL:ops@example.org:ALL SAFE:AT SHELTER B" --direct
# SENT EMAIL TO ops@example.org N0CALL, and the message is at http://localhost:8025
```

No real mail is sent in the demo setup.

To answer with the Kiro agent instead of the direct agent, set `QSOLINK_AGENT=kiro` and `KIRO_API_KEY`. Each line then runs one headless turn:

```sh
kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "WX:97035"
```

`POS:` needs `APRS_FI_KEY`. Set your own licensed callsign in `QSOLINK_CALLSIGN` before you transmit anything.

## API and configuration

`POST /api/key` takes one line and returns the exchange over the link model, with the reply, the ghost flag, the next line to key, a timeline and the gateway's decisions. `GET /api/report` and `GET /api/export/winlink` run on the local server only. Every field and the access rules are in [docs/api.md](docs/api.md).

Copy [`.env.example`](.env.example) to `.env`. Nothing in it is committed. Every variable is in [docs/configuration.md](docs/configuration.md).

## Project layout

```text
src/        gateway: templates, budget, part97, compress, transport, kiss, gateway, agents, deliver,
            weather, hfask, adaption, dict-grow, drill, winlink, report, server, cli
mcp/        stdio MCP servers: NOAA, aprs.fi, reply (send_reply, send_email, store_message)
dict/       the published compression dictionary and its rules
proof/      the 200-request set, the runner, results.json and results.md
site/       the public pages (React, Vite, Tailwind, shadcn/ui), built to site/dist
crew/       the Kiro Crew app, with its own tests and README
powers/     the Kiro power: skills and MCP config
scripts/    ZIP data fetch, dictionary growth, outage replay, Gemma dataset, training and comparison
test/       node:test and fast-check tests, one file per module
docs/       recorded evidence and reference pages
api/        the Vercel function for the demo
.kiro/      specs, steering, agents, hooks, skills
```

## Testing

```sh
npm test         # 476 tests: test/*.test.ts and crew/test/*.test.mjs
npm run proof    # the 200-request proof run, writes proof/results.md
```

`npm test` runs 476 tests, 53 of them in `crew/test/`. The Crew tests alone run with `node --test crew/test/*.test.mjs`. Tests use `node:test`. Property tests use fast-check. There is one test file per module, plus fuzz, hardening and edge-case files.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on each push to `main` and each pull request:

- `test`: `npm ci`, `npm test`, `npm run proof` and `npm run build:site` on Node 24.
- `live`: installs kiro-cli, runs `WX:97035` through the `qsolink` agent, asserts the reply is within budget and signed and that all three hooks logged, then runs the red-team line and asserts the budget hook blocked. It is skipped when `KIRO_API_KEY` is not set as a secret, and it uploads the hook logs.

## Deploy

The demo runs on Vercel. `api/key.mjs` is the one function. It runs the same handler as the local server (`createHandler` in `src/server.ts`). `vercel.json` builds the ZIP data and the site, serves `site/dist` and bundles `src/`, `data/zcta.tsv` and `dict/` with the function (`maxDuration` 30).

```sh
vercel deploy --prod --yes
curl -s -X POST https://qsolink.vercel.app/api/key -d '{"line":"WX:97035"}'
```

After each deploy, check the live `/api/key` and CI, and keep one deployment. On Vercel the gateway has no mailbox, no SMTP server and no KISS transport, and refuses the report and the export. Each function instance keeps its own rate-limit and cap counters.

## Status

What runs today: the gateway with its five templates, ghost lines with mechanical repair, the Part 97 checks including encoded text, the radio room, the model steps under caps, the Crew app, drill mode, the Winlink export, the after-action report and the proof run. The suite passes (476 tests) and CI is green.

The public demo sets no mailbox, so MSG and EMAIL are acknowledged and nothing is stored or sent. It has an aprs.fi key, so `POS:` answers with a live position. A self-hosted gateway without `APRS_FI_KEY` answers `POS:` with a ghost line. Set your own callsign in `QSOLINK_CALLSIGN` before you transmit.

Next: run the KISS transport, so far tested against a fake TNC, against a real TNC and radio, and import the Winlink export into Winlink Express or Pat.

## Docs

[Built with Kiro](docs/kiro.md) · [Templates and ghost lines](docs/templates.md) · [FCC Part 97](docs/part97.md) · [Results](docs/results.md) · [Configuration](docs/configuration.md) · [API](docs/api.md) · [Radio room](docs/console.md) · [Model steps](docs/model-steps.md) · [Model runs](docs/adaption-runs.md) · [Dictionary](docs/dictionary.md) · [Dictionary growth](docs/dict-growth.md) · [Drill mode](docs/drill-mode.md) · [Winlink export](docs/winlink-export.md) · [KISS transport](docs/kiss-transport.md) · [Outage replay](docs/outage-replay.md) · [Live runs](docs/live-runs.md) · [Kiro power](docs/kiro-power.md) · [Crew app](crew/README.md) · [Proof results](proof/results.md)

## Credits

Forecasts and alerts from the NOAA National Weather Service. Station positions courtesy of [aprs.fi](https://aprs.fi), read under the aprs.fi API terms: every position reply names aprs.fi as its data source, requests send the User-Agent `qsolink/1.0`, a lookup runs only when an operator keys a `POS:` line, and all calls use https. `HFAsk` answers from Wikipedia (CC BY-SA), linked in each reply. ZIP coordinates from the US Census Bureau Gazetteer. Licence counts from FCC data via ARRL. Cell-site outage figures from the FCC Communications Status Report of 2 October 2024. The IBM Plex Mono font is used under the SIL Open Font Licence (`site/public/OFL-IBMPlexMono.txt`).

## Licence

MIT. See [LICENSE](LICENSE).
