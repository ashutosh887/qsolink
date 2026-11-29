<div align="center">

<img src="site/public/favicon.svg" width="56" height="56" alt="">

# QSOLink

**Ask the internet over ham radio. One line goes up, and one reply that fits the radio comes back.**

[![ci](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml/badge.svg)](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-blue.svg)
![built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7c3aed.svg)

[Site](https://qsolink.vercel.app) · [Demo](https://qsolink.vercel.app/demo) · [Quick start](#quick-start) · [How it works](https://qsolink.vercel.app/how) · [Results](https://qsolink.vercel.app/results) · [Built with Kiro](https://qsolink.vercel.app/kiro) · [Crew app](https://qsolink.vercel.app/crew)

<br>

[![QSOLink: the page hero, then a recorded exchange where a slip gets a ghost line and the corrected line is queued](docs/demo.gif)](https://qsolink.vercel.app/demo)

</div>

## Why

366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026). When cell towers and broadband go down, HF radio still reaches them. A 300-baud packet link carries a few hundred bytes per reply, and a round trip takes minutes.

QSOLink sits on the internet side. You key one line in a fixed template. A Kiro agent fetches the answer and sends back one reply that fits the 300-baud byte budget and ends with the station callsign. The agent gets no second turn, so it cannot ask "what did you mean?" about a bad line. It sends a ghost line that names the exact line to key next.

```text
> MSG N4HUR:BRIDGE ON ROUTE 9 OUT
< ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT N0CALL

> WX:97035
< Overnight: Slight Chance Light Rain, 44F, wind 5 mph NE Sunday: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL
```

## Try it

Open the **[demo page](https://qsolink.vercel.app/demo)** and send one of these lines. The public page answers with the direct agent (no model) over a simulated link with fades and drops, and it uses live NOAA and Wikipedia data.

| Template | What comes back |
|---|---|
| `WX:<ZIP>` | Forecast and active alerts, from NOAA. If NOAA is down, the last good forecast, marked `CACHED 3H:` with its age |
| `POS:<CALLSIGN>` | Last known position, from aprs.fi (needs an aprs.fi key) |
| `HFAsk:<QUESTION>` | A short answer with its source: six built-in emergency topics, then Wikipedia |
| `MSG:<CALLSIGN>:<TEXT>` | `STORED MSG M1 FOR W1AW` when a mailbox is set, otherwise `QUEUED MSG TO W1AW` (the public page) |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | `SENT EMAIL TO <TO>` when an SMTP server is set (MailHog in the demo), otherwise `QUEUED EMAIL TO <TO>` (the public page) |

## Quick start

You need Node 22.18 or newer. Node runs the gateway's TypeScript with type stripping, so the gateway has no build step. The site in `site/` is React, Vite, Tailwind and shadcn/ui, prerendered to six pages listed in [`site/src/pages.ts`](site/src/pages.ts): home, demo, how it works, results, Kiro and Crew.

```sh
npm install
npm run setup:data     # Census ZIP-to-coordinates file, into data/
npm run build:site     # builds the six pages into site/dist
cp .env.example .env   # set QSOLINK_CALLSIGN to your callsign
npm start              # http://localhost:8787
```

One line from the command line, and the tests:

```sh
node --experimental-strip-types src/cli.ts "WX:97035" --direct
npm test               # unit and property-based tests, gateway and crew/
npm run proof          # the 200-request proof run, writes proof/results.md
```

To deliver EMAIL to a local MailHog and keep MSG in a mailbox file:

```sh
docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog
QSOLINK_SMTP_HOST=127.0.0.1 QSOLINK_MAILBOX=data/mailbox.jsonl \
  node --experimental-strip-types src/cli.ts "EMAIL:ops@example.org:ALL SAFE:AT SHELTER B" --direct
# SENT EMAIL TO ops@example.org N0CALL; the message is at http://localhost:8025
```

To answer with the Kiro agent instead of the direct agent, set `QSOLINK_AGENT=kiro`. Each line then runs:

```sh
kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "<line>"
```

<details>
<summary>Configuration</summary>

| Variable | Purpose |
|---|---|
| `QSOLINK_CALLSIGN` | Station callsign that ends every reply. Default `N0CALL`. |
| `QSOLINK_AGENT` | `direct` answers from the data sources with no model. `kiro` runs one headless Kiro turn per line. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. |
| `KIRO_API_KEY` | For `kiro-cli` without an interactive login, such as CI. The live CI job runs only when this secret is set. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_DROP_RATE`, `QSOLINK_FADE_RATE` | Simulated link losses, 0 to 1. Defaults 0.05 and 0.08. |
| `QSOLINK_MODE` | Byte-budget mode: `hf300` (256 bytes, default), `hf1200` (1024) or `vara` (4096). |
| `QSOLINK_HOOK_LOG` | Optional file. Each hook decision is appended as one JSON line. |
| `QSOLINK_SMTP_HOST`, `QSOLINK_SMTP_PORT` | SMTP server for `EMAIL:`, such as MailHog on `127.0.0.1` port `1025` (the default port). Unset: EMAIL is acknowledged only. |
| `QSOLINK_MAILBOX` | JSON-lines file for `MSG:`, such as `data/mailbox.jsonl`. Each message is stored with an id and the destination callsign. Unset: MSG is acknowledged only. |
| `QSOLINK_WX_CACHE` | Optional JSON file, such as `data/wx-cache.json`, that keeps the last good forecast per ZIP across restarts. The in-memory cache works without it. |

</details>

## How it works

```mermaid
flowchart LR
    OP["Operator<br/>keys one line"] -->|"HF, 300 baud"| P
    subgraph GW ["Gateway"]
        P["Parse the template"] -->|bad line| G["Ghost line<br/>names the next line"]
        P -->|valid| A["Kiro agent<br/>one turn, MCP tools"]
        A --> H["Hooks: byte budget, Part 97<br/>exit 2 blocks the reply"]
    end
    G --> R["One signed reply"]
    H --> R
    R -->|"HF, 300 baud"| OP2["Operator"]
```

- Plain code in [`src/templates.ts`](src/templates.ts) parses the line. The model writes only the answer text.
- The agent can answer only through the `send_reply` MCP tool. Two `PreToolUse` hooks run before that tool: one blocks a reply over the byte budget, the other blocks a reply with no callsign or with business content.
- The gateway applies the same rules in code after the agent returns, so every reply is one line, within budget and signed, whichever agent answered.
- The 256-byte budget is QSOLink's setting for 300-baud packet. No protocol sets it. All budgets live in one table in [`src/budget.ts`](src/budget.ts).

| Part | Real or simulated |
|---|---|
| Radio link | Simulated. [`src/transport.ts`](src/transport.ts) models 300 baud with drops and fades and reports airtime. Nothing transmits on air. |
| Kiro agent, hooks, MCP servers | Real, in headless `kiro-cli`. Recorded runs are in [`docs/live-runs.md`](docs/live-runs.md). |
| NOAA, aprs.fi, Wikipedia | Real. aprs.fi needs `APRS_FI_KEY`. |
| EMAIL and MSG delivery | Real when configured. EMAIL goes over SMTP from [`src/deliver.ts`](src/deliver.ts) (no dependencies) to MailHog in the demo, so no real mail is sent. MSG is stored in the `QSOLINK_MAILBOX` file for the destination station. The public page sets neither, so it only acknowledges. |
| NOAA outage replay | Real. When api.weather.gov fails or takes over 8 s, WX answers from the last good forecast for that ZIP, marked `CACHED <age>:`. With nothing cached, the reply is the usual ghost line. |

## Results

`npm run proof` replays 200 requests, 30 of them malformed on purpose, as operator sessions of up to 3 round trips over the simulated link. The baseline sends the raw source text with no budget, no callsign and no ghost lines. QSOLink runs with a stub agent in place of the model, so the run is offline and repeatable. Mean ± standard deviation over 5 runs:

| Measure | Baseline | QSOLink |
|---|---|---|
| Requests answered within 3 round trips | 67.6% ± 0.4% | **98.8% ± 0.6%** |
| Malformed requests answered | 0.0% ± 0.0% | **94.7% ± 3.0%** |
| Replies within 256 bytes | 72.3% ± 0.9% | **100.0% ± 0.0%** |
| Replies ending with the callsign | 0.0% ± 0.0% | **100.0% ± 0.0%** |
| Airtime per request (s) | 6.4 ± 0.1 | 9.3 ± 0.2 |

QSOLink spends more airtime because it answers the requests the baseline leaves unanswered. Per-template results are in [`proof/results.md`](proof/results.md) and on the [results page](https://qsolink.vercel.app/results).

## Model steps (optional)

The Kiro agent still answers each line. With `ADAPTION_API_KEY` set and `QSOLINK_ADAPTION=1`, the gateway can also call models served by [Adaption Labs](https://adaptionlabs.ai) at four points. With either one missing, the gateway calls no model and sends the replies described above. The public site runs with both unset.

| Step | Line | Model | What it does |
|---|---|---|---|
| Reply language | `WX:97035 LANG:TL` | `nemotron-SEA-LION-v4.8-120b-a12b` | Translates the finished reply. Codes: TL, ID, MS, VI, TH, ES (`LANGS` in `src/templates.ts`). |
| Squeeze | any answer that would end in `…TX CUT` | `glm-5.3-flash` | Rewrites the text to fit the budget, in up to three passes. 12 of 12 live attempts fit on 29 Nov 2026. | |
| Free text | a line that matches no template | `glm-5.3-flash` | Offers a template line in the ghost reply. The operator keys it. |
| Claim check | a rewritten HFAsk answer | `deepseek-v4-flash` | Names claims the source does not state. A flagged rewrite is replaced by the source's first sentence. |

Each output passes a check in code before it is sent: within the byte budget, callsign last and signed once, every number of the source still present, and for a suggested line, a parse by the same parser the gateway uses. A failed check, a timeout, a rate limit or a network error sends the reply the model-free path would have sent. The spec (`R6` to `R10`, Properties 15 to 21) and [`src/adaption.ts`](src/adaption.ts) hold the rules. [`docs/adaption-runs.md`](docs/adaption-runs.md) records live calls with their inputs, outputs, times and the failures seen. The proof run covers these steps with a stub model, so it measures what the checks let through and says nothing about model quality.

`npm run grow:dict` asks `deepseek-v4-flash` for new dictionary entries at build time. Code keeps an entry only if its token is shorter than its phrase, collides with no token or word in the corpus, and saves bytes. The 18 kept entries save 13.6% of the bytes on the proof set's 170 valid lines. See [`docs/dict-growth.md`](docs/dict-growth.md).

## Built with Kiro

Kiro built QSOLink and runs it. The specs, steering and agents live in `.kiro/`, and headless `kiro-cli` answers each message. The [Kiro page](https://qsolink.vercel.app/kiro) shows the same parts with the real hook JSON.

| Feature | Where it is used |
|---|---|
| Specs | [`.kiro/specs/qsolink-templates/`](.kiro/specs/qsolink-templates/): EARS requirements, design and tasks, with 21 correctness properties, each checked by a fast-check test. One property found three dictionary tokens longer than the words they replace; I fixed the tokens and made the property strict. [`.kiro/specs/keep-gateway-answering/`](.kiro/specs/keep-gateway-answering/) is the spec for the Crew app. |
| Hooks | In [`.kiro/agents/qsolink.json`](.kiro/agents/qsolink.json), so they run only for the runtime agent: a template check on the prompt, and byte-budget and Part 97 checks before `send_reply`. Scripts in [`.kiro/hooks/scripts/`](.kiro/hooks/scripts/). |
| Development hooks | [`.kiro/hooks/dev-tests.json`](.kiro/hooks/dev-tests.json): after the agent saves `dict/dictionary.json`, `dict/README.md`, `src/templates.ts` or `src/budget.ts`, a `PostFileSave` hook runs the matching test file through [`dev-test.mjs`](.kiro/hooks/scripts/dev-test.mjs) and reports a failure back to the agent. These hooks run tests and change no files. |
| Skills | [`.kiro/skills/add-template/`](.kiro/skills/add-template/SKILL.md): the steps, taken from the code, for adding a sixth template without breaking the parser, ghost lines, byte budget, Part 97 check, spec, tests, proof set or dictionary. |
| Powers | [`powers/qsolink/`](powers/qsolink/): a power with a `plugin.json` manifest, an `on-air-rules` skill (reply rules and Part 97) and an `mcp.json` that starts the servers in `mcp/`. Install with `kiro-cli powers install ./powers/qsolink` from a checkout. |
| Custom agents | `qsolink` has three MCP servers and nothing else; shell, file writes and web access are denied. `qsolink-redteam` is told to break the rules: live, the hooks blocked its 1547-byte reply and its unsigned reply, and it resent both in compliance. |
| MCP | [`mcp/`](mcp/): small stdio servers for NOAA, aprs.fi and the reply. The reply server also has `send_email` and `store_message`, so the Kiro agent delivers EMAIL and MSG through the same code as the direct agent. |
| Steering | [`.kiro/steering/`](.kiro/steering/): product, tech, structure and Part 97 rules. The runtime agent loads `part97.md` and `product.md`. |
| Headless CLI | [`src/agents.ts`](src/agents.ts) runs one `kiro-cli` turn per line. A CI job runs a live line and the red-team line when `KIRO_API_KEY` is set. |
| Kiro Crew | [`crew/`](crew/) polls the gateway mailbox every minute on a cron, notifies the owner when the gateway goes down and shows traffic on a dashboard. See the [Crew page](https://qsolink.vercel.app/crew) and [`crew/README.md`](crew/README.md). |

The live runtime caught three problems the unit tests could not: an agent config the CLI rejected, tool calls headless mode could not approve, and a callsign the agent could not see. See [`docs/live-runs.md`](docs/live-runs.md).

## FCC Part 97

- **§97.119(a)**: every reply ends with the station callsign. A hook and the gateway code both enforce it.
- **§97.113(a)(2)-(3)**: business traffic is refused with `ERR:PART97:NO BUSINESS TRAFFIC`.
- **§97.113(a)(4)** and **§97.309(a)(4)**: no encoding that obscures meaning, and any publicly documented technique is allowed. The compression dictionary is published in [`dict/`](dict/) and changes only through a commit, so anyone can expand a reply.
- **§97.113(a)(5)**: QSOLink is for emergencies and for when the internet is down. Regular traffic that other services carry belongs on those services.

## Credits

Forecasts and alerts from the [NOAA National Weather Service](https://www.weather.gov). Station positions courtesy of [aprs.fi](https://aprs.fi). HFAsk answers from [Wikipedia](https://en.wikipedia.org) (CC BY-SA), linked in each reply. ZIP coordinates from the US Census Bureau Gazetteer. Licence counts from FCC data via ARRL.

MIT licence. See [LICENSE](LICENSE).
