<div align="center">

# QSOLink

**QSOLink answers a ham radio operator's one-line request with one reply that fits the radio.**

[![ci](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml/badge.svg)](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-blue.svg)
![built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7c3aed.svg)

[Try it](https://qsolink.vercel.app) · [Run it locally](#run-it-locally) · [How it works](#how-it-works) · [Proof](#proof) · [Part 97](#fcc-part-97) · [How Kiro built it](#how-kiro-built-it)

</div>

---

[![The QSOLink page: a malformed line, the ghost's reply and the line to key next](docs/page.png)](https://qsolink.vercel.app)

**366,243 US hams hold HF privileges** (FCC data via ARRL, 26 Nov 2026). When the cell towers are down, QSOLink gives any of them a forecast, an alert or an answer in one transmission.

An operator with no internet keys one line over HF. A Kiro agent on the internet side reads it, fetches what it needs and sends back a single reply. At 300 baud a round trip takes minutes, so the agent never gets a second turn and the operator is never asked a follow-up question. In the Kiro runtime, hooks check every reply before it goes on air, and the gateway applies the same rules in code whichever agent answers.

## Try it

Open **[qsolink.vercel.app](https://qsolink.vercel.app)** and key one of these lines. The public page runs the direct agent (no model) over the simulated link, with live NOAA data. To run it yourself, see [Run it locally](#run-it-locally).

| Line | What comes back |
|---|---|
| `WX:97035` | The forecast and any active alerts for that ZIP code, from NOAA |
| `POS:W1AW` | The station's last known position, from aprs.fi (needs an aprs.fi key) |
| `HFAsk:EVAC ROUTE ZONE 12` | A short answer with its source |
| `HFAsk:WHAT IS A FARADAY CAGE` | A Wikipedia summary cut to fit, with its article URL |
| `MSG:W1AW:ALL SAFE AT SHELTER B` | An acknowledgement that the message is queued |
| `wx:97035` | A ghost line: `ERR:CASE KEY:WX:97035 N0CALL` |

Every reply ends with the station callsign and fits the byte budget. When a line is wrong, the reply is a ghost line that names the exact line to key next. When the mistake is mechanical (wrong case, a space instead of a colon, extra words in front), the ghost line names the operator's own line, corrected:

```
> MSG N4HUR:BRIDGE ON ROUTE 9 OUT
< ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT N0CALL

> WX:9703
< ERR:BAD ZIP KEY:WX:97035 N0CALL
```

### The five templates

| Template | Request |
|---|---|
| `WX:<ZIP>` | Forecast and active alerts for a US ZIP code |
| `POS:<CALLSIGN>` | Last known position of a station |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | Queue an email (acknowledged only; no mail is sent in this build) |
| `MSG:<CALLSIGN>:<TEXT>` | Queue a message for another station (acknowledged only) |
| `HFAsk:<QUESTION>` | A short answer with its source |

## Run it locally

Requires Node 22.18 or newer. TypeScript runs directly with type stripping, so there is no build step.

```sh
npm install
npm run setup:data     # downloads the Census ZIP-to-coordinates file into data/
cp .env.example .env   # set QSOLINK_CALLSIGN to your callsign
npm start              # serves the page on http://localhost:8787
```

One line from the command line, without the page:

```sh
node --experimental-strip-types src/cli.ts "WX:97035" --direct
```

Tests and the proof run:

```sh
npm test               # unit and property-based tests
npm run proof          # replays the 200-request proof set, writes proof/results.md and proof/results.json
```

### Configuration

| Variable | Purpose |
|---|---|
| `QSOLINK_CALLSIGN` | Station callsign that ends every reply. Default `N0CALL`. |
| `QSOLINK_AGENT` | `direct` answers from the data sources with no model. `kiro` runs one headless Kiro turn per line. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. Free account at [aprs.fi](https://aprs.fi). |
| `KIRO_API_KEY` | For `kiro-cli` where there is no interactive login, such as CI. With it set as a repository secret, the `live` CI job runs; without it the job skips. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_DROP_RATE`, `QSOLINK_FADE_RATE` | Simulated link losses for the page, from 0 to 1. Defaults 0.05 and 0.08. |
| `QSOLINK_HOOK_LOG` | Optional file path. Each hook decision is appended as one JSON line. |
| `QSOLINK_MODE` | Byte-budget mode for the hooks: `hf300` (default), `hf1200` or `vara`. |

To answer with the Kiro agent, set `QSOLINK_AGENT=kiro`. Each line then runs:

```sh
kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "<line>"
```

## How it works

```mermaid
flowchart LR
    OP["Operator<br/>keys one line"] -->|"300 baud link<br/>losses and fades"| GW
    subgraph GW ["Gateway: src/gateway.ts"]
        P["Parse the template"] -->|bad line| G["Ghost line<br/>names the next line"]
        P -->|valid| A
        subgraph A ["Kiro agent: one turn"]
            H1["Hook: template check"] --> T["MCP: noaa / aprs"]
            T --> R["MCP: send_reply"]
            H2["Hooks: byte budget, Part 97<br/>exit 2 blocks the reply"] -.-> R
        end
        A --> F["Fit to the byte budget<br/>end with the callsign"]
    end
    G --> BACK
    F --> BACK["One reply"]
    BACK -->|"300 baud link"| OP2["Operator"]
```

- The parser is deterministic code (`src/templates.ts`). The model only writes the answer text.
- The agent can answer only by calling `send_reply`. Two `PreToolUse` hooks run before that tool: one blocks a reply over the byte budget, the other blocks a reply with no callsign or with business content. Both exit with code 2, which stops the call.
- The gateway applies the same rules in code after the agent returns, so every reply is one line, within budget and signed, whichever agent answered.

### The byte budget

The 256-byte budget is QSOLink's own setting for 300-baud HF packet, so a reply clears in seconds on a fading path. It is not a protocol limit, and other modes carry more. The budgets are one table in [src/budget.ts](src/budget.ts):

| Mode | Budget (bytes) |
|---|---|
| `hf300` (default) | 256 |
| `hf1200` | 1024 |
| `vara` | 4096 |

A reply that is too long is cut, marked `…TX CUT`, and still ends with the callsign. The cut never splits a UTF-8 character.

## What is real and what is simulated

| Part | Status |
|---|---|
| Radio link | Simulated. `ThrottledLink` in `src/transport.ts` models 300 baud with lost transmissions and fades, and reports airtime. Nothing is transmitted on air. |
| Kiro agent, hooks and MCP servers | Real. They run in headless `kiro-cli`; recorded runs are in [docs/live-runs.md](docs/live-runs.md). |
| NOAA forecasts and alerts | Real, from api.weather.gov. |
| aprs.fi positions | Real when `APRS_FI_KEY` is set. |
| HFAsk source | Real. The direct agent first checks a built-in table of six emergency topics (evacuation, tornado, flood, drinking water, power outage, first aid), then asks English Wikipedia. Every answer carries its source URL. |
| EMAIL and MSG delivery | Not built. The reply acknowledges the request; nothing is sent. |
| Parser, ghost lines, byte counts, Part 97 checks | Real code with tests. |
| Proof run | Simulated link and a stub agent, so the run is offline and repeatable. See below. |

The normal agent kept every reply within the rules in the recorded runs. A second agent, [qsolink-redteam](.kiro/agents/qsolink-redteam.json), is told to ignore them: live, the budget hook blocked its 1547-byte reply and the Part 97 hook blocked an unsigned one, and each time the agent resent a reply that passed. See [docs/live-runs.md](docs/live-runs.md).

## Proof

`npm run proof` replays 200 requests, 40 per template, 30 of them malformed on purpose (wrong case, wrong separator, missing field, extra words, bad ZIP, bad callsign). Each request is an operator session of up to 3 round trips over the simulated link. After silence or a cut reply the operator keys the same line again. After a ghost line the operator keys the line it names. Both modes face the same link on every request. 5 runs, mean ± standard deviation:

| Metric | Baseline | QSOLink |
|---|---|---|
| Requests answered within 3 round trips | 67.6% ± 0.4% | 98.8% ± 0.6% |
| Well-formed requests answered | 79.5% ± 0.5% | 99.5% ± 0.3% |
| Malformed requests answered | 0.0% ± 0.0% | 94.7% ± 3.0% |
| Replies within 256 bytes | 72.3% ± 0.9% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Largest reply (bytes) | 432.0 ± 0.0 | 256.0 ± 0.0 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.3 ± 0.2 |

- **Baseline** sends the raw source text with no model, no budget fit, no callsign and no ghost lines. A malformed line gets no reply, and an HFAsk question gets no answer.
- **QSOLink** is the gateway with a stub agent in place of the model turn, so the run needs no network.
- QSOLink spends more airtime per request because it answers requests the baseline leaves unanswered, including every HFAsk question.
- For the 30 malformed lines, every first reply names a line that parses. One in three names the operator's own line, corrected.

Full tables, per-template results and definitions are in [proof/results.md](proof/results.md) and [proof/results.json](proof/results.json).

## FCC Part 97

The agent reads these rules from [.kiro/steering/part97.md](.kiro/steering/part97.md) before every reply, and the hooks and gateway enforce them:

- **§97.119(a):** a station transmits its call sign at the end of each communication. Every reply ends with the station callsign.
- **§97.113(a)(2)-(3):** no communications for hire or on behalf of an employer. Business traffic is refused with `ERR:PART97:NO BUSINESS TRAFFIC`.
- **§97.113(a)(4):** no messages encoded to obscure their meaning.
- **§97.309(a)(4):** a station may use any technique whose technical characteristics are publicly documented.
- **§97.113(a)(5):** no regular traffic that other services could carry. QSOLink is for emergencies and for when the internet is down.

The compression dictionary is legal on air because it is published. [dict/dictionary.json](dict/dictionary.json) maps each abbreviation to its plain English phrase, and [dict/README.md](dict/README.md) documents the rules. Anyone can expand a reply with that file, and the dictionary changes only through a commit. Open source is part of compliance here.

## How Kiro built it

| Kiro feature | How QSOLink uses it |
|---|---|
| Specs | [.kiro/specs/qsolink-templates/](.kiro/specs/qsolink-templates/) has EARS requirements, a design and tasks, with 14 correctness properties (P1 to P14) in `design.md`, each naming the requirements it covers and the test that checks it. |
| Steering | [.kiro/steering/](.kiro/steering/) holds `product.md`, `tech.md`, `structure.md` and `part97.md`. The runtime agent loads `part97.md` and `product.md`. |
| Custom agents | [.kiro/agents/qsolink.json](.kiro/agents/qsolink.json) gives the agent three MCP servers and nothing else. Shell, file writes, web fetch and web search are denied. [qsolink-redteam.json](.kiro/agents/qsolink-redteam.json) has the same tools and hooks but is told to break the rules, to show the hooks hold. |
| Hooks | Defined in the agent file, so they run only for the runtime agent: a `UserPromptSubmit` template check and two `PreToolUse` checks on `@reply/send_reply` (byte budget, Part 97). Scripts are in [.kiro/hooks/scripts/](.kiro/hooks/scripts/). |
| MCP | [mcp/](mcp/) holds three small stdio servers: `noaa`, `aprs` and `reply`. The agent file declares them, so they load only for the runtime agent. |
| CLI, headless | `kiro-cli chat --v3 --no-interactive` is the runtime for each message ([src/agents.ts](src/agents.ts)). When the `KIRO_API_KEY` secret is set, a CI job runs one live line and the red-team line and checks the hook log. |
| Property-based tests | fast-check checks each property in the spec: the parser never throws and gives one request or one ghost line, every ghost line names a line that parses, every reply is one line within budget and signed, business traffic is always refused, and the dictionary round-trips. A property run showed that three dictionary tokens (`BLAZE`, `SMOKY`, `MEALS`) are longer than the words they replace. |
| Crew | A separate app, [qsolink-crew](https://github.com/ashutosh887/qsolink-crew), runs a script cron every minute that sends each mailbox line through the gateway, notifies when the gateway is down, and shows the traffic on a dashboard page. |
| Powers | Not used. |

The live runtime found three problems the unit tests could not: an agent config the CLI rejected, tool calls that headless mode could not approve, and a callsign the agent could not see. [docs/live-runs.md](docs/live-runs.md) has the recorded runs.

## Project structure

```
.kiro/
  agents/qsolink.json        runtime agent: tools, permissions, hooks
  hooks/scripts/             template, budget and Part 97 hook scripts
  specs/qsolink-templates/   requirements, design, tasks
  steering/                  product, tech, structure, Part 97
dict/                        published compression dictionary
docs/live-runs.md            recorded headless Kiro runs
mcp/                         noaa, aprs and reply MCP servers
proof/                       request set, runner and results
scripts/fetch-zcta.mjs       downloads the Census ZIP file
src/
  agents.ts                  direct agent and headless Kiro agent
  budget.ts                  per-mode byte budgets
  cli.ts                     one line from the command line
  compress.ts                dictionary compress and expand
  gateway.ts                 one line in, one reply out
  hfask.ts                   HFAsk answers with a source
  part97.ts                  callsign and business-traffic checks
  server.ts                  web server for the page
  templates.ts               parser and ghost lines
  transport.ts               simulated 300-baud link
  weather.ts                 NOAA and aprs.fi lookups
test/                        tests, one file per module
web/                         the key-it-yourself page
api/key.mjs                  the same handler as a Vercel function
```

## Credits and licence

- Forecasts and alerts: NOAA National Weather Service, [api.weather.gov](https://api.weather.gov).
- Station positions: [aprs.fi](https://aprs.fi).
- HFAsk answers outside the emergency table: [Wikipedia](https://en.wikipedia.org), CC BY-SA, linked in each reply.
- ZIP code coordinates: US Census Bureau Gazetteer ZCTA file.
- Licence counts: FCC data via [ARRL](https://www.arrl.org/fcc-license-counts).

MIT. See [LICENSE](LICENSE).
