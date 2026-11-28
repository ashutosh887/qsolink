366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026). When the cell towers are down, QSOLink gives any of them a forecast, an alert or an answer in one transmission.

# QSOLink

QSOLink is a gateway between amateur radio operators on HF (no internet, 300-baud packet) and internet data. The operator keys one line in one of five templates. A Kiro agent on the internet side gets one turn and answers in one reply that fits the byte budget for the link. A round trip takes minutes, so there is no follow-up. Every failure returns a "ghost" line that names the exact next line to key.

| Template | Meaning |
|---|---|
| `WX:<ZIP>` | Forecast and active alerts for a US ZIP code |
| `POS:<CALLSIGN>` | Last known position of a station, from aprs.fi |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | Queue an email (acknowledged only in this build; no mail is sent) |
| `MSG:<CALLSIGN>:<TEXT>` | Queue a message for another station (acknowledged only) |
| `HFAsk:<QUESTION>` | A short answer with its source |

Example exchange (the station callsign is whatever `QSOLINK_CALLSIGN` is set to; `N0CALL` is the default):

```
> WX:97035
< <forecast and any alerts, within 256 bytes> N0CALL

> wx:97035
< ERR:CASE KEY:WX:97035 N0CALL

> POS:W1AW5
< ERR:BAD CALLSIGN KEY:POS:W1AW N0CALL
```

The replies after the first line are the ghost lines the parser produces (`src/templates.ts`). The forecast text comes from live NOAA data and varies.

## Quick start

Requires Node 22.6 or newer. TypeScript runs directly with type stripping, so there is no build step.

```sh
npm install                       # installs fast-check, the only dependency (dev)
npm run setup:data                 # downloads the Census ZIP-to-coordinates file into data/
cp .env.example .env              # then fill in the values (see below)
npm start                         # serves the terminal page
```

Open http://localhost:8787 and key a line.

```sh
npm test                          # unit and property tests (node:test, fast-check)
npm run proof                     # replays the 200-line proof set, writes proof/results.md and proof/results.json
npm run proof:gen                 # regenerates proof/messages.jsonl
```

Environment variables read by the code:

| Variable | Used for |
|---|---|
| `QSOLINK_CALLSIGN` | Station callsign appended to every reply. Default `N0CALL`. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. Free account at https://aprs.fi. |
| `QSOLINK_AGENT` | Set to `kiro` to answer each line with a headless `kiro-cli` run. Any other value uses the direct data-source agent. |
| `KIRO_API_KEY` | Needed by `kiro-cli` in headless mode. Keep it in the environment, never in the repo. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_OUTBOX` | Path where the `send_reply` tool writes the reply. Set per message by the gateway. |

## How it works

```
 operator            simulated link              gateway                    sources
 --------            --------------              -------                    -------
 one line  -------> 300 baud, fades, ------> parse (templates.ts)
 WX:97035            drops (transport.ts)         |
                                                  | bad line -> ghost line "ERR:... KEY:<valid line>"
                                                  v
                                           Part 97 check (part97.ts)
                                                  |
                                                  v
                                          agent, one turn
                                          direct agent, or
                                          kiro-cli --v3 --no-interactive --agent qsolink
                                            |  MCP: noaa, aprs, reply
                                            |------------------------------> NOAA api.weather.gov
                                            |------------------------------> aprs.fi
                                                  |
                                                  v
                                       fit to byte budget (budget.ts)
                                       end with callsign (97.119(a))
                                                  |
 reply  <------- 300 baud, fades, <-------------- one reply
```

Inside the Kiro runtime, three hooks in `.kiro/hooks/qsolink.json` gate the turn:

- `UserPromptSubmit` runs the template check and tells the agent to send the ghost line when the line is malformed.
- `PreToolUse` on `@reply/send_reply` runs the byte budget check and exits 2 when the reply is over budget.
- `PreToolUse` on `@reply/send_reply` runs the Part 97 check and exits 2 when the callsign is missing or the text is business traffic.

The gateway (`src/gateway.ts`) applies the same rules in code, so a reply is always one line, within budget, and ends with the callsign.

## Real and simulated

| Part | Status |
|---|---|
| Radio link (300 baud, fades, drops) | Simulated. `ThrottledLink` runs in process and reports the airtime it would take. Nothing transmits on air. |
| Proof run's agent | Simulated. A deterministic offline stub with canned WX, POS, EMAIL and MSG text. No model and no network are called. |
| HFAsk source | Simulated. A static table of 5 topics (tornado, flood, water, power outage, first aid) in `src/hfask.ts`. Any other question gets `ERR:NO SOURCE`. |
| EMAIL and MSG delivery | Not implemented. The reply acknowledges the request. No mail is sent. |
| NOAA weather and alerts | Real. `WX:` calls api.weather.gov through `src/weather.ts` and `mcp/noaa.mjs`. |
| Template parser and ghost lines | Real. `src/templates.ts`. |
| Hooks | Real scripts with tests that replay recorded hook events. |
| Byte counts | Real. Measured with UTF-8 byte length in `src/budget.ts`. |
| Kiro agent definition | Real file, `.kiro/agents/qsolink.json`. |

**Not yet verified:** the hooks, the agent file and the MCP wiring have not been run against live `kiro-cli` in headless mode. The repo has no recorded live run. The hook scripts and MCP servers are tested on their own, and `kiroAgent()` in `src/agents.ts` is written for the headless call, but the end-to-end path through Kiro is untested.

## Proof

`npm run proof` replays 200 messages (30 malformed on purpose) in two modes over the same simulated link: 5 runs, seeds 1 to 5, 300 baud, drop rate 0.05, fade rate 0.08 each way. Values are mean ± sample SD over the runs. Full output is in [proof/results.md](proof/results.md) and [proof/results.json](proof/results.json).

**The agent in this run is a stub and the link is simulated.**

| Metric | Baseline | QSOLink |
|---|---|---|
| Mean bytes per round trip (up + down) | 138.9 ± 4.9 | 196.3 ± 5.0 |
| Mean airtime per round trip at 300 baud (s) | 4.5 ± 0.2 | 6.3 ± 0.1 |
| Valid lines answered, no follow-up | 61.9% ± 2.7% | 66.2% ± 3.0% |
| Malformed lines answered with one usable ghost line | 0.0% ± 0.0% | 74.0% ± 6.4% |
| Replies within 256 bytes | 75.9% ± 1.3% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Largest reply (bytes) | 431.8 ± 0.4 | 256.0 ± 0.0 |

Valid lines answered, by template:

| Template | Baseline | QSOLink |
|---|---|---|
| WX | 74.7% ± 7.1% | 74.7% ± 7.1% |
| POS | 78.8% ± 6.0% | 78.8% ± 6.0% |
| EMAIL | 80.0% ± 5.7% | 80.0% ± 5.7% |
| MSG | 75.9% ± 7.0% | 75.9% ± 7.0% |
| HFAsk | 0.0% ± 0.0% | 21.8% ± 2.6% |

Caveats:

- The baseline is `directAgent` from `src/agents.ts` with NOAA and aprs.fi replaced by stub text, and with no hooks, compression, budget fit or ghost lines.
- QSOLink uses `handle()` from `src/gateway.ts` with stub WX, POS, EMAIL and MSG text. HFAsk uses `hfaskAgent(staticSearch)`.
- QSOLink sends more bytes per round trip than the baseline (196.3 against 138.9), because it answers malformed lines and ends every reply with the callsign. The gain is in compliance and in failures that tell the operator what to key next, not in fewer bytes.
- Drops and fades hit both modes identically per message. A reply that is cut or dropped on the way down counts as not answered.
- Valid-line answer rates for WX, POS, EMAIL and MSG are the same in both modes. That is the link loss, not the agent.
- The HFAsk rate is low because the static table covers few questions.

## Byte budget

The 256-byte budget at 300 baud is QSOLink's own setting, not a protocol limit. Other modes carry more. The budgets live in one table in [src/budget.ts](src/budget.ts):

| Mode | Budget (bytes) |
|---|---|
| `hf300` (default) | 256 |
| `hf1200` | 1024 |
| `vara` | 4096 |

A reply over budget is cut and ends with `…TX CUT`. The cut never splits a UTF-8 character. The reply still ends with the callsign.

## FCC Part 97

The agent follows these rules from 47 CFR Part 97 before every reply (also in `.kiro/steering/part97.md`):

- **97.119(a):** transmit the call sign at the end of each communication. Every reply ends with the station callsign.
- **97.113(a)(2)-(3):** no communications for hire and none on behalf of an employer. The gateway refuses business traffic with `ERR:PART97:NO BUSINESS TRAFFIC`.
- **97.113(a)(4):** no messages encoded to obscure their meaning. QSOLink uses plain substitution only. Nothing is encrypted or keyed.
- **97.309(a)(4):** a station may use any technique whose technical characteristics have been documented publicly.
- **97.113(a)(5):** no regular communications that could reasonably be furnished through other radio services. QSOLink is for emergencies and for when the internet is down. It is not an email service for everyday use.

The compression dictionary is legal on air because it is published. [dict/dictionary.json](dict/dictionary.json) holds 82 abbreviations, each mapped to its plain English phrase, and [dict/README.md](dict/README.md) documents the rules. Anyone can reverse a message with that file. The dictionary does not change without a commit.

## Kiro

| Surface | Used | What it does here |
|---|---|---|
| Specs | Yes | `.kiro/specs/qsolink-templates/` holds EARS requirements, design, tasks and correctness properties P1 to P5. Task 9 (dictionary and HFAsk) is not ticked in `tasks.md`. There is no `bugfix.md`. |
| Steering | Yes | `.kiro/steering/` holds product, tech, structure, part97 and memory files. The agent loads `part97.md` as a resource. |
| Hooks | Yes | Three hooks in `.kiro/hooks/qsolink.json`: template check, byte budget, Part 97 check. Scripts are in `.kiro/hooks/scripts/`. |
| Custom agents | Yes | `.kiro/agents/qsolink.json` limits the agent to the `noaa`, `aprs` and `reply` tools and denies shell, file write, web fetch and web search. |
| MCP | Yes | `mcp/noaa.mjs`, `mcp/aprs.mjs` and `mcp/reply.mjs`, configured in `.kiro/settings/mcp.json`. |
| CLI headless | Written, not yet run live | `src/agents.ts` runs `kiro-cli chat --v3 --no-interactive --agent qsolink` for each line when `QSOLINK_AGENT=kiro`. No live run is recorded. |
| Property-based testing | Yes | fast-check tests for P1 to P5. They run under `npm test` with node:test, not in the IDE. |
| IDE | Not recorded | The repo does not record which parts were built in the IDE. |
| Web | Not used | |
| Powers | Not used | |
| Crew | In progress | The Crew app is a separate repo, `qsolink-crew`. |

## Potential Impact

366,243 US operators hold General, Advanced or Extra privileges and so have HF access (FCC data via ARRL, 26 Nov 2026, from 727,845 active US licenses). QSOLink targets the case where cell and internet service are down and an operator needs a forecast, an alert or a short answer. It is positioned as an emergency tool because Part 97 limits regular traffic that other radio services could carry.

## Technological Implementation

The runtime is one headless Kiro turn per message, with three hooks that block a reply over budget, a reply with no callsign, and business traffic. The custom agent has no shell, file write or web access, and its only outputs are three MCP tools. The parser, budget, link and gateway are covered by 52 tests, including fast-check properties for one reply per line, the byte budget, ghost lines and the trailing callsign. The live headless path has not been run yet.

## Design

The web page is a terminal. A visitor types a line, sees the reply byte count against the budget, and watches airtime on the simulated 300-baud link. A bad line gets a ghost reply that shows the next line to key. The page states that nothing transmits on air and credits aprs.fi.

## Idea

HF operators have no internet, and a round trip takes minutes, so the agent gets one turn and cannot ask a question. QSOLink treats that limit as the design: a fixed template grammar, a byte budget per mode, a ghost line for every failure, and a published dictionary so the compression is legal on air.

## Presentation

The terminal page at http://localhost:8787 lets anyone try the five templates against the simulated link. The proof table above is generated from a committed run, and the real and simulated table says which parts are stubs. A video and a write-up are not in this repo yet.

## Project layout

```
.kiro/
  agents/qsolink.json        runtime agent (tools, permissions)
  hooks/qsolink.json         hook definitions
  hooks/scripts/             template, budget and part97 hook scripts
  settings/mcp.json          MCP server wiring
  specs/qsolink-templates/   requirements, design, tasks
  steering/                  product, tech, structure, part97, memory
data/                        ZIP coordinates (downloaded, not committed)
dict/                        published compression dictionary and its rules
mcp/                         noaa, aprs and reply MCP servers
proof/                       proof set, runner, results.md and results.json
scripts/fetch-zcta.mjs       downloads the Census ZIP file
src/
  agents.ts                  direct agent and headless kiro-cli agent
  budget.ts                  per-mode byte budgets
  cli.ts                     command-line entry
  compress.ts                dictionary compress and expand
  gateway.ts                 handle(): one line in, one reply out
  hfask.ts                   HFAsk agent and static source
  part97.ts                  callsign and business-traffic checks
  server.ts                  web server and link timeline
  templates.ts               parser and ghost lines
  transport.ts               Transport interface and ThrottledLink
  weather.ts                 NOAA and aprs.fi lookups
test/                        one test file per module
web/                         the terminal page
```

## Credits

- Weather data and alerts: NOAA / National Weather Service, https://api.weather.gov.
- Station positions: [aprs.fi](https://aprs.fi).
- ZIP code coordinates: US Census Bureau Gazetteer ZCTA file.
- Licence counts: FCC data via ARRL, https://www.arrl.org/fcc-license-counts.

## Licence

MIT. See [LICENSE](LICENSE).
