<div align="center">

<img src="site/public/favicon.svg" width="56" height="56" alt="">

# QSOLink

**Ask the internet from HF radio with no internet. Key one line, get one signed reply that fits a 300-baud link.**

[![ci](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml/badge.svg)](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-blue.svg)
![tests](https://img.shields.io/badge/tests-475%20pass-brightgreen.svg)
![built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7c3aed.svg)

[Site](https://qsolink.vercel.app) · [Demo](https://qsolink.vercel.app/demo) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Results](#results) · [Built with Kiro](#built-with-kiro) · [Crew app](#kiro-crew-app) · [Part 97](#fcc-part-97) · [Docs](#docs)

<br>

[![A recorded exchange where a slip gets a ghost line and the corrected line is queued](docs/demo.gif)](https://qsolink.vercel.app/demo)

</div>

QSOLink is a gateway for ham radio operators on HF who have no internet. The operator keys one line in a fixed template. QSOLink fetches the answer and returns one reply that fits the 300-baud byte budget and ends with the station callsign. It is for emergency nets and internet-down situations, not for hams who have internet.

## Why

366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026). When cell towers and broadband go down, HF radio still reaches them. A 300-baud packet link carries a few hundred bytes per reply, and a round trip takes minutes.

After Hurricane Helene in September 2024, the FCC's status report of 2 October 2024 counted 38.3% of cell sites out of service across the affected North Carolina counties. In Buncombe County, which holds Asheville, 195 of 347 cell sites (56.2%) were out. 654,220 cable and wireline subscribers had lost telephone, TV or internet service across the disaster area. Source: [FCC Communications Status Report, 2 Oct 2024](https://docs.fcc.gov/public/attachments/DOC-406099A1.pdf).

The agent gets one turn. It cannot ask "what did you mean?", because the operator would wait minutes for the question. Every failure returns a ghost line that names the exact line to key next.

```text
> MSG N4HUR:BRIDGE ON ROUTE 9 OUT
< ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT N0CALL

> WX:97035
< Overnight: Slight Chance Light Rain, 44F, wind 5 mph NE Sunday: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL
```

## Try it

Open https://qsolink.vercel.app/demo, the radio room. Build a line in the composer, key it and read the reply in plain words. A Start here strip offers four missions, Disaster day keys five scripted lines, and full screen is the primary button. The answers come from live NOAA and Wikipedia data. See [docs/console.md](docs/console.md).

## Quick start

You need Node 22.18 or newer. Node runs the gateway's TypeScript with type stripping, so the gateway has no build step.

```sh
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

The CLI prints the reply, then the uplink time, the downlink time and the reply size. Settings, email delivery and the Kiro agent mode are in [docs/configuration.md](docs/configuration.md).

## How it works

```mermaid
flowchart LR
  Op[Operator] -->|one line| Link[300-baud link]
  Link --> Parse[templates.ts parser]
  Parse -->|valid| Agent[Agent: direct or Kiro]
  Parse -->|malformed| Ghost[Ghost line]
  Agent --> Check[Budget and Part 97 checks]
  Check -->|pass| Reply[Signed reply]
  Check -->|fail| Ghost
  Reply --> Link
  Ghost --> Link
```

- Plain code in `src/templates.ts` parses the line. The model writes only the answer text.
- The Kiro agent can answer only through the `send_reply` MCP tool. Two `PreToolUse` hooks run before it. One blocks a reply over the byte budget. The other blocks a reply with no callsign or with business content.
- The gateway applies the same rules in code after the agent returns, so every reply is one line, within budget and signed, whichever agent answered.
- Budgets live in one table in `src/budget.ts`: `hf300` is 256 bytes, `hf1200` is 1024 and `vara` is 4096. The 256-byte figure is our setting, not a protocol limit.
- A reply cut on the link is replaced by `ERR:TX CUT KEY:<line>`. A dropped reply gets `ERR:LINK DROPPED KEY:<line>`. If api.weather.gov fails or takes over 8 seconds, `WX` answers from the last good forecast and marks it `CACHED 3H` (34 of 34 proof-set ZIPs, with NOAA stubbed as unreachable; see [docs/outage-replay.md](docs/outage-replay.md)).

## Templates

Each line is one of five templates. `MSG` and `EMAIL` also accept `PRI:EMERGENCY|PRIORITY|WELFARE|ROUTINE` and `FMT:ICS213` at the end. These are modifiers, not a sixth template.

| Template | Example line | Reply |
| --- | --- | --- |
| `WX:<ZIP>` | `WX:97035` | NOAA forecast and alerts for the ZIP. |
| `POS:<CALLSIGN>` | `POS:W1AW` | Last known position from aprs.fi. Needs `APRS_FI_KEY`. |
| `HFAsk:<QUESTION>` | `HFAsk:WHERE IS SHELTER` | Short answer with its source: six built-in emergency topics, then Wikipedia. |
| `MSG:<CALLSIGN>:<TEXT>` | `MSG:W1AW:BRIDGE OUT` | `QUEUED MSG TO W1AW N0CALL`, or `STORED MSG M1 FOR W1AW` when a mailbox is set. |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | `EMAIL:ops@example.org:ALL SAFE:AT SHELTER B` | `QUEUED EMAIL TO ...`, or `SENT EMAIL TO ...` when an SMTP server is set. |

## Ghost lines

A ghost line starts with `ERR:`, names the cause, gives `KEY:` and the exact line to send next, and ends with the callsign.

| Failure | Ghost line |
| --- | --- |
| Missing separator | `ERR:SEPARATOR KEY:MSG:N4HUR:HI N0CALL` |
| Source unavailable | `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC` |
| Reply cut on the link | `ERR:TX CUT KEY:<the line you sent>` |
| Reply lost on the link | `ERR:LINK DROPPED KEY:<the line you sent>` |
| Business traffic | `ERR:PART97:NO BUSINESS TRAFFIC` (no `KEY:`, because no corrected line would be legal) |

In the proof run, the line named by the ghost line for all 30 malformed requests passes the parser. For 14 of the 30 (46.7%), it is the operator's own line corrected. For the rest it is the template example.

## Results

`npm run proof` replays 200 requests, 30 of them malformed on purpose, as operator sessions of up to 3 round trips over a 300-baud link model (5% drop rate, per-byte fade). The baseline sends the raw source text with no budget, no callsign and no ghost lines. QSOLink runs with a stub agent, so the run is offline and repeatable. Values are mean ± standard deviation over 5 seeded runs, from `proof/results.json`.

| Measure | Baseline | QSOLink |
| --- | --- | --- |
| Requests answered within 3 round trips | 67.6% ± 0.4% | 98.8% ± 0.6% |
| Valid requests answered | 79.5% ± 0.5% | 99.5% ± 0.3% |
| Malformed requests answered | 0.0% ± 0.0% | 94.7% ± 3.0% |
| Replies within 256 bytes | 72.3% ± 0.9% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Longest reply (bytes) | 432 | 256 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.4 ± 0.2 |

QSOLink spends more airtime because it answers requests the baseline leaves unanswered. Per-template results are in `proof/results.md`.

## Built with Kiro

Kiro built QSOLink and runs it. Headless `kiro-cli` answers each message.

| Kiro feature | Where and what |
| --- | --- |
| Specs | Four specs. `qsolink-templates` has 31 properties, numbered 1 to 31. `model-steps` (MS-1 to MS-7), `keep-gateway-answering` (KG-1 to KG-5, the Crew app) and `try-it-room` (TR-1 to TR-6) number their own. Each property has a fast-check test. |
| Hooks | `.kiro/agents/qsolink.json` holds the runtime hooks: template check, byte budget and Part 97. Scripts are in `.kiro/hooks/scripts/`. |
| Development hooks | `.kiro/hooks/dev-tests.json` runs the matching test after a save. `.kiro/hooks/proof-on-save.json` replays the offline proof set. The dictionary save hook fired in Kiro CLI 3.7.1. |
| Steering | `.kiro/steering/`. The runtime agent loads only `part97.md`, `product.md` and `dict/README.md`. `.kiroignore` keeps `.env`, `data/` and build output out of Kiro's reads. |
| Skills | `.kiro/skills/add-template/` lists the steps for adding a template without breaking the parser, budget, Part 97 check, spec, tests or proof set. |
| Powers | `powers/` holds a `plugin.json` manifest, the `on-air-rules` and `dev-workflow` skills and an `mcp.json` for the servers in `mcp/`. Install it from a checkout with `export QSOLINK_HOME="$PWD"` and `kiro-cli powers install ./powers`. The install ran in Kiro CLI 3.7, the skills loaded and the three MCP servers connected. No tool call went through the power. See [docs/kiro-power.md](docs/kiro-power.md). |
| Custom agents | `qsolink` (three MCP servers, no shell or web), `qsolink-redteam` (told to break the rules) and `part97-reviewer` (read-only diff review, run headless in Kiro CLI 3.7.1). Tool access is set with `permissions` rules in each agent file. |
| MCP | `mcp/` has stdio servers for NOAA, aprs.fi and the reply (`send_reply`, `send_email`, `store_message`). |
| Property-based tests | `test/*.test.ts` use fast-check for the parser, budget, dictionary, ghost lines, model-step checks and KISS framing. Fuzz tests in `test/fuzz-*.test.ts` found six bugs, and review found more, among them SMTP header injection. All are fixed. |
| Kiro CLI | `kiro-cli` 3.7.0 and 3.7.1 run the runtime agent headless (`src/agents.ts`) and host the development agents. |
| Kiro Crew | `crew/`. See below. |
| Kiro IDE, Kiro Web | Not used. |
| Not shown inside Kiro | The `src/templates.ts`, `src/budget.ts` and proof-on-save hooks did not fire in a recorded run, and no hook exit code was captured. Their scripts are tested in `test/hook-scripts.test.ts`. See [docs/live-runs.md](docs/live-runs.md). |

The live runtime caught three problems the unit tests could not: an agent config the CLI rejected, tool calls headless mode could not approve, and a callsign the agent could not see. See [docs/live-runs.md](docs/live-runs.md).

## Kiro Crew app

`crew/` is a Kiro Crew app that runs the gateway unattended. A cron script reads `data/inbox/*.txt` every 60 seconds and sends each line to the gateway. A dashboard lists the traffic and the ghost lines, and a failed poll sends a notification. An hourly net log counts traffic and writes a plain-text after-action summary. The app has 53 of the 475 tests. On 30 Nov 2026 both crons, the gateway-down notice and recovery, and the dashboard ran inside a live Crew 0.13.1 gateway ([docs/live-runs.md](docs/live-runs.md)). It is also published on its own at [ashutosh887/qsolink-crew](https://github.com/ashutosh887/qsolink-crew). See [crew/README.md](crew/README.md).

```sh
kirocrew app install ./crew
kirocrew app install https://github.com/ashutosh887/qsolink-crew.git
kirocrew app enable qsolink-crew
```

## FCC Part 97

- 97.119(a): every reply ends with the station callsign. A hook and the gateway code both enforce it.
- 97.113(a)(2)-(3): business traffic is refused with `ERR:PART97:NO BUSINESS TRAFFIC`.
- 97.113(a)(4) and 97.309(a)(4): no encoding that obscures meaning, and any publicly documented technique is allowed. The compression dictionary is published in `dict/` and changes only through a commit.
- 97.113(a)(5): QSOLink is for emergencies and internet-down use. Regular traffic that other services carry belongs on those services.

## Status

What runs today: the gateway, the five templates, ghost lines, the Part 97 checks, the radio room demo, the Crew app and the proof run. Drill mode (`QSOLINK_DRILL=1`) marks every reply and stored message `EXERCISE`, as [docs/drill-mode.md](docs/drill-mode.md) describes. `GET /api/export/winlink` returns stored MSG traffic as Winlink B2F text, and `GET /api/report` returns an after-action report. Both are for the station's own operator: the server binds `127.0.0.1` unless `QSOLINK_HOST` says otherwise, and both answer only loopback clients unless `QSOLINK_EXPORT_TOKEN` is set. See [docs/winlink-export.md](docs/winlink-export.md).

Next: a run of the KISS transport against a TNC and a radio (it has only met a fake TNC, see [docs/kiss-transport.md](docs/kiss-transport.md)), an import test of the Winlink export in Winlink Express or Pat, and serving the trained LoRA adapter for the squeeze step (no adapter is in use today, see [docs/model-steps.md](docs/model-steps.md)). The public demo has no mailbox and no aprs.fi key set, so MSG and EMAIL are acknowledged and `POS:` answers with a ghost line. Set your own callsign in `QSOLINK_CALLSIGN` before you transmit.

## Docs

[Configuration](docs/configuration.md) · [Model steps](docs/model-steps.md) · [Demo console](docs/console.md) · [API](docs/api.md) · [KISS transport](docs/kiss-transport.md) · [Outage replay](docs/outage-replay.md) · [Live runs](docs/live-runs.md) · [Dictionary growth](docs/dict-growth.md) · [Gemma adapter](docs/gemma-adapter.md) · [Drill mode](docs/drill-mode.md) · [Winlink export](docs/winlink-export.md) · [Kiro power](docs/kiro-power.md)

## Testing

```sh
npm test         # 475 tests: test/*.test.ts and crew/test/*.test.mjs
npm run proof    # the 200-request proof run, writes proof/results.md
```

CI runs the tests, the proof run and the site build on each push.

## Credits

Forecasts and alerts from the NOAA National Weather Service. Station positions courtesy of aprs.fi. HFAsk answers from Wikipedia (CC BY-SA), linked in each reply. ZIP coordinates from the US Census Bureau Gazetteer. Licence counts from FCC data via ARRL.

## Licence

MIT. See [LICENSE](LICENSE).
