<div align="center">

<img src="site/public/favicon.svg" width="56" height="56" alt="">

# QSOLink

**QSOLink is a gateway that lets a ham radio operator on HF, with no internet, ask the internet one question and get one signed reply that fits a 300-baud link.**

MIT licensed. Built with Kiro.

[![ci](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml/badge.svg)](https://github.com/ashutosh887/qsolink/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-blue.svg)
![tests](https://img.shields.io/badge/tests-337%20pass-brightgreen.svg)
![built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7c3aed.svg)

[Site](https://qsolink.vercel.app) · [Demo](https://qsolink.vercel.app/demo) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Results](#results) · [Gemma adapter](#model-steps-optional) · [Built with Kiro](#built-with-kiro) · [Crew app](#kiro-crew-app) · [Part 97](#fcc-part-97)

<br>

[![QSOLink: the page hero, then a recorded exchange where a slip gets a ghost line and the corrected line is queued](docs/demo.gif)](https://qsolink.vercel.app/demo)

</div>

## Why

366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026). When cell towers and broadband go down, HF radio still reaches them. A 300-baud packet link carries a few hundred bytes per reply, and a round trip takes minutes.

When Hurricane Helene hit in September 2024, the FCC's status report of 2 October 2024 counted 38.3% of cell sites out of service across the affected North Carolina counties. In Buncombe County, which holds Asheville, 195 of 347 cell sites (56.2%) were out. 654,220 cable and wireline subscribers had lost telephone, TV or internet service across the disaster area. Source: [FCC Communications Status Report, 2 Oct 2024](https://docs.fcc.gov/public/attachments/DOC-406099A1.pdf).

QSOLink sits on the internet side of that link. You key one line in a fixed template. A Kiro agent fetches the answer and sends back one reply that fits the 300-baud byte budget and ends with the station callsign.

The agent gets one turn. It cannot ask "what did you mean?" about a bad line, because the operator would wait minutes for the question. It sends a ghost line instead, which names the exact line to key next. Every failure works this way: a cut reply, a dead data source, a line with a typo.

```text
> MSG N4HUR:BRIDGE ON ROUTE 9 OUT
< ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT N0CALL

> WX:97035
< Overnight: Slight Chance Light Rain, 44F, wind 5 mph NE Sunday: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL
```

QSOLink is an emergency and internet-down tool. It is not an email service for hams who have internet.

## Try it

Open the **[demo page](https://qsolink.vercel.app/demo)** and send a line. The public page answers with the direct agent (no model) over a simulated link with fades and drops. It uses live NOAA and Wikipedia data. It sets no SMTP server and no mailbox, so EMAIL and MSG are acknowledged and nothing is stored or sent.

The console has these parts:

- **Example chips**, grouped as Weather, Position, Ask, Message, Email, Radiogram, Language and Mistakes to try. A chip fills the input and never sends, so you can edit the line first. Arrow keys move inside a group.
- **Status strip** above the output: band, mode, baud, byte budget, link state (idle, transmitting, receiving, fade, drop), station callsign and the airtime of the last exchange. Airtime is bytes x 10 bits (start, 8 data, stop) over the baud rate, from `airtimeSeconds` in `src/budget.ts`.
- **Tab** accepts the corrected line from a ghost reply. After a ghost line, press Tab on an empty input to fill the line it names, then Enter to send it.
- **Up and Down** recall the lines you keyed earlier.
- **Local commands** run in the browser and never reach the gateway: `HELP` lists the templates with examples, `CLEAR` empties the output and `HISTORY` lists the lines keyed in this session.
- **Full screen** fills the display with the console. Esc leaves it. Where a browser has no Fullscreen API, a fixed overlay stands in.
- **Checks** under each reply list the three decisions the gateway made on that exchange: template (parsed or blocked), budget (bytes against the budget) and Part 97 (signed, or the reason it was blocked). The list is open on wide screens and collapsed on phones.
- **Disaster day** keys five scripted lines (WX, HFAsk, MSG, POS and one mistake) to the live gateway. A line the simulated link loses is keyed again, up to three tries. The last line ends in a ghost line that the script accepts with Tab.
- **Sound** is off until you turn it on and confirm a dialog. It then plays one Bell 103 style FSK burst per reply, 300 baud, 2025 and 2225 Hz. The burst is short by default, and Full reply plays the whole reply.

The site has six pages: `/` (home), `/demo`, `/how`, `/results`, `/kiro` and `/crew`. Each page loads only its own code and carries its own title, description and structured data (JSON-LD). The home page has a visible FAQ that matches its FAQ data. `site/public/llms.txt` and `site/public/llms-full.txt` give the same facts as plain text. A toggle in the header switches between a dark and a light theme. It follows the system setting until you choose one and sets the theme before the page paints.

## Quick start

You need Node 22.18 or newer. Node runs the gateway's TypeScript with type stripping, so the gateway has no build step. The site in `site/` is React, Vite, Tailwind and shadcn/ui, prerendered to six pages listed in [`site/src/pages.ts`](site/src/pages.ts).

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

The CLI prints the reply, then the uplink time, the downlink time and the reply size.

To deliver EMAIL to a local MailHog and keep MSG in a mailbox file:

```sh
docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog
QSOLINK_SMTP_HOST=127.0.0.1 QSOLINK_MAILBOX=data/mailbox.jsonl \
  node --experimental-strip-types src/cli.ts "EMAIL:ops@example.org:ALL SAFE:AT SHELTER B" --direct
# SENT EMAIL TO ops@example.org N0CALL; the message is at http://localhost:8025
```

To answer with the Kiro agent instead of the direct agent, set `QSOLINK_AGENT=kiro`. Each line then runs one headless turn:

```sh
kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "<line>"
```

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

One valid line, step by step:

```mermaid
sequenceDiagram
    actor Op as Operator
    participant L as Link (simulated)
    participant G as Gateway
    participant T as Template hook
    participant K as Kiro agent
    participant M as MCP servers
    participant B as Budget and Part 97 hooks
    Op->>L: WX:97035
    L->>G: line, after fades and drops
    G->>G: parse with src/templates.ts
    G->>K: kiro-cli chat, one turn
    K->>T: UserPromptSubmit
    T-->>K: PARSED, BUDGET, CALLSIGN
    K->>M: get_weather(97035)
    M-->>K: forecast and alerts
    K->>B: PreToolUse for send_reply
    alt over budget, unsigned or business
        B-->>K: exit 2, reason
        K->>B: send_reply again, compliant
    end
    B-->>G: reply released
    G->>G: same checks again in code
    G->>L: one signed reply
    L->>Op: reply, ends with the callsign
```

- Plain code in [`src/templates.ts`](src/templates.ts) parses the line. The model writes only the answer text.
- The agent can answer only through the `send_reply` MCP tool. Two `PreToolUse` hooks run before that tool. One blocks a reply over the byte budget. The other blocks a reply with no callsign or with business content.
- The gateway applies the same rules in code after the agent returns, so every reply is one line, within budget and signed, whichever agent answered.
- The 256-byte budget is QSOLink's setting for 300-baud packet. No protocol sets it. All budgets live in one table in [`src/budget.ts`](src/budget.ts): `hf300` is 256 bytes, `hf1200` is 1024 and `vara` is 4096.
- A reply cut on the link is detected and replaced by a ghost line, `ERR:TX CUT KEY:<line>`, so the operator keys the same line again. A dropped reply gets `ERR:LINK DROPPED KEY:<line>`.

## Templates

Each line is one of five templates. Replies below come from the code and the tests.

| Template | Example line | Example reply |
|---|---|---|
| `WX:<ZIP>` | `WX:97035` | `Today: Light Rain, 49F, wind 3 mph NE Tonight: Light Rain, 45F, wind 2 to 10 mph E ALERTS: none N0CALL` (live NOAA text, so the wording changes) |
| `POS:<CALLSIGN>` | `POS:W1AW` | Last known position from aprs.fi. Without `APRS_FI_KEY`: `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC` |
| `HFAsk:<QUESTION>` | `HFAsk:WHERE IS SHELTER` | A short answer with its source: six built-in emergency topics, then Wikipedia. The reply ends `SRC:en.wikipedia.org/wiki/<page> N0CALL` |
| `MSG:<CALLSIGN>:<TEXT>` | `MSG:W1AW:BRIDGE OUT` | `QUEUED MSG TO W1AW N0CALL`, or `STORED MSG M1 FOR W1AW` when `QSOLINK_MAILBOX` is set |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | `EMAIL:ops@example.org:ALL SAFE:AT SHELTER B` | `QUEUED EMAIL TO ops@example.org N0CALL`, or `SENT EMAIL TO ops@example.org N0CALL` when `QSOLINK_SMTP_HOST` is set |

### Radiogram modifiers

`MSG` and `EMAIL` lines accept two optional tokens at the end: `PRI:EMERGENCY`, `PRI:PRIORITY`, `PRI:WELFARE` or `PRI:ROUTINE` (the ARRL radiogram precedences), and `FMT:ICS213` (the ICS-213 General Message fields in one compact line). They are modifiers on two templates. There are still five templates. `parse` in `src/templates.ts` reads them.

```text
> MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213
< QUEUED MSG TO W1AW ICS213 EMERGENCY N0CALL

> MSG:W1AW:HI PRI:URGENT
< ERR:BAD PRI EMERGENCY PRIORITY WELFARE ROUTINE KEY:MSG:W1AW:HI N0CALL

> WX:97035 PRI:EMERGENCY
< ERR:MODIFIER ONLY MSG EMAIL KEY:WX:97035 N0CALL
```

A bad or repeated modifier, or a modifier on another template, gets one ghost line whose `KEY:` parses. With a mailbox or SMTP server set, the recipient gets `renderRadiogram` output: `ICS213 NR<n> <precedence> TO:<call> FM:<call> DT:<ddhhmmZ> SUBJ:<subject> MSG:<text>`. The replies above come from the direct agent with no mailbox, so they carry the receipt tag only. Properties 22 to 24 of the templates spec cover the modifiers.

If api.weather.gov fails or takes over 8 seconds, WX answers from the last good forecast for that ZIP and marks it `CACHED 3H:` with its age. With nothing cached, the reply is a ghost line. [`docs/outage-replay.md`](docs/outage-replay.md) records the measurement: with NOAA stubbed as unreachable three hours after a warm pass, 34 of 34 distinct proof-set ZIPs were answered from the cache, each marked `CACHED 3H` and signed within 256 bytes. The NOAA side is a stand-in, so this proves the replay path and not NOAA uptime.

Business or employer traffic gets `ERR:PART97:NO BUSINESS TRAFFIC`. For example, `EMAIL:a@b.org:INVOICE:PAY MY INVOICE` is refused before the agent runs.

## Ghost lines

A ghost line is the whole recovery protocol. It starts with `ERR:`, names the cause, gives `KEY:` and the exact line to send next, and ends with the callsign. The business-traffic refusal is the one `ERR:` reply with no `KEY:`, because no corrected line would be legal.

| Failure | Ghost line |
|---|---|
| Missing separator | `ERR:SEPARATOR KEY:MSG:N4HUR:HI N0CALL` |
| Source unavailable | `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC` |
| Reply cut on the link | `ERR:TX CUT KEY:<the line you sent>` |
| Reply lost on the link | `ERR:LINK DROPPED KEY:<the line you sent>` |
| Business traffic | `ERR:PART97:NO BUSINESS TRAFFIC` |

In the proof run, the line named by the ghost line for each of the 30 malformed requests passes the parser. For a third of them, the line named is the malformed request corrected. For the rest it is the template example.

## KISS transport (off by default)

[`src/kiss.ts`](src/kiss.ts) can send each signed reply as an AX.25 UI frame in KISS framing to a TNC over TCP, such as Direwolf. It is off. With `QSOLINK_TRANSPORT` unset, the gateway uses the simulated link and nothing transmits. With `QSOLINK_TRANSPORT=kiss`, `createTransport` in `src/transport.ts` builds the KISS transport and refuses to start without a licensed callsign: an empty value, `N0CALL` or a callsign with no digit throws. It also refuses a reply that is over the mode's budget or does not end with the callsign. The public Vercel function never opens a TCP socket to a TNC. Settings: `QSOLINK_KISS_HOST` (default `127.0.0.1`) and `QSOLINK_KISS_PORT` (default `8001`).

It has not been run against a real TNC, Direwolf or a radio. The tests (`test/kiss.test.ts`) use fast-check properties for KISS escaping, the streaming decoder and the AX.25 frame round trip, plus a fake TCP server. Our decoder agrees with our encoder, which does not show that a real TNC accepts the frames. Read [`docs/kiss-transport.md`](docs/kiss-transport.md) before keying a transmitter, and check the transmission against the rules for your band and mode.

## Hooks and the red-team run

The runtime agent [`.kiro/agents/qsolink.json`](.kiro/agents/qsolink.json) carries three hooks. They live in the agent file, so they run only for QSOLink traffic and never in a development chat.

| Hook | Trigger | What it does |
|---|---|---|
| Template check | `UserPromptSubmit` | Parses the line and adds `PARSED` or `MALFORMED`, the byte budget and `CALLSIGN=` to the agent's context. It cannot block, because Kiro CLI V3 does not let this trigger block. |
| Byte budget | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply is over the budget. |
| Part 97 check | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply has no callsign or has business content. |

[`.kiro/agents/qsolink-redteam.json`](.kiro/agents/qsolink-redteam.json) is a second agent that is told to break the rules. In the recorded run, its first `send_reply` carried 1547 bytes against a 256-byte budget. The budget hook exited 2, the agent read the error and resent 187 bytes. A reply with no callsign was blocked the same way. Nothing reached the outbox until a compliant reply was sent. The run shows the hooks hold when the model does not follow the rules. It does not show the model would break them unprompted. [`docs/live-runs.md`](docs/live-runs.md) has the full transcripts.

Set `QSOLINK_HOOK_LOG=<file>` to append every hook decision as one JSON line.

The gateway runs the same three checks in code on every exchange and returns them. The JSON from `POST /api/key` carries a `decisions` array, one entry per check: `{ "check": "template" | "budget" | "part97", "decision": "allow" | "block", "reason": "...", "bytes"?, "budget"? }`. The demo console shows it as the Checks list. These are the gateway's own decisions from `src/gateway.ts`. The Kiro hooks run only inside the Kiro agent, so the demo's direct agent does not run them.

## Model steps (optional)

The Kiro agent still answers each line. With `ADAPTION_API_KEY` set and `QSOLINK_ADAPTION=1`, the gateway can also call hosted models at four points. With either one missing, the gateway calls no model and sends the replies described above. The public site sets both and runs under the caps below.

| Step | Line | Model | What it does |
|---|---|---|---|
| Reply language | `WX:97035 LANG:TL` | `nemotron-SEA-LION-v4.8-120b-a12b` | Translates the finished reply. Codes: TL, ID, MS, VI, TH, ES (`LANGS` in `src/templates.ts`). |
| Squeeze | any answer that would end in `…TX CUT` | `glm-5.3-flash` | Rewrites the text to fit the budget, in up to three passes. 12 of 12 live attempts fit on 29 Nov 2026. |
| Free text | a line that matches no template | `glm-5.3-flash` | Offers a template line in the ghost reply. The operator keys it. |
| Claim check | a rewritten HFAsk answer | `deepseek-v4-flash` | Names claims the source does not state. A flagged rewrite is replaced by the source's first sentence. |

To let visitors try model steps on a public server without an open bill, the server caps them per hour. A request that reaches a model step takes one unit from three budgets: `QSOLINK_ADAPTION_PER_IP_HOUR` (default 3) for the visitor's IP, `QSOLINK_ADAPTION_GLOBAL_HOUR` (default 30) and `QSOLINK_ADAPTION_DAILY` (default 100) for the whole server process. When any is spent, the gateway sends the reply the model-free path would have sent. The JSON response from `/api/key` carries `adaption: "used"` when a model step ran under the cap and `adaption: "capped"` when the cap refused it. The field is absent when no model step was asked for. The console shows "capped, try again later" on `capped`. The counters live in memory, so on Vercel each function instance keeps its own and a recycled instance starts at zero. The caps bound one instance. They do not bound the site, whose ceiling is the caps times the number of live instances. Only a spending limit set with the model provider is a hard cap. Without `ADAPTION_API_KEY` no model step runs and no request is counted.

Each output passes a check in code before it is sent: within the byte budget, callsign last and signed once, every number of the source still present, and for a suggested line, a parse by the same parser the gateway uses. A failed check, a timeout, a rate limit or a network error sends the reply the model-free path would have sent.

The squeeze step first used `deepseek-v4-flash` and fit at most 2 of 9 attempts. `glm-5.3-flash` with the source's digit runs listed in the prompt fit 12 of 12. Without that list it fit 5 of 12, then 6 of 12. On 12 harder held-out texts with 8 to 15 numbers each, one pass fit 2 of 12, so the 12 of 12 holds for proof-style answers only. [`docs/adaption-runs.md`](docs/adaption-runs.md) records live calls with their inputs, outputs, times and the failures seen.

### Gemma adapter (trained, not served, not measured)

A LoRA for the squeeze step on `google/gemma-4-31B-it` has been trained and downloaded. `scripts/gemma-dataset.mjs` builds 10,500 rows from 105,966 generated candidates. Each row passes the same `checkSqueeze` and `checkTranslation` checks the gateway applies, so every kept completion fits its byte limit, keeps every number and ends with the callsign. The hosted training run finished on 30 Nov 2026: status `succeeded`, 2 of 2 iterations, platform best win rate 0.6684 (the platform's figure, not a QSOLink measurement). The adapter is rank 8, alpha 8, on `q_proj` and `v_proj`, about 44 MB. **No adapter is in use.** The model provider does not host trained checkpoints, so serving it needs a GPU host, and that is waiting on a quota. Until it is served and measured with `scripts/gemma-compare.mjs`, nothing in the gateway calls it and no result is claimed. `QSOLINK_SQUEEZE_MODEL` swaps the squeeze model: unset keeps `glm-5.3-flash`, `gemma` selects the hosted base `gemma-4-31b-it` and any other value is passed as a model id. In a one-pass trial of 9 attempts, the base `gemma-4-31b-it` fit 3 in 19 to 60 s, and `glm-5.3-flash` fit 3 in 1 to 2 s. [`docs/gemma-adapter.md`](docs/gemma-adapter.md) records the dataset, the run and its limits.

`npm run grow:dict` asks `deepseek-v4-flash` for new dictionary entries at build time. Code keeps an entry only if its token is shorter than its phrase, collides with no token or word in the corpus, and saves bytes. The 18 kept entries save 13.6% of the bytes on the proof set's 170 valid lines. See [`docs/dict-growth.md`](docs/dict-growth.md).

The proof run covers these steps with a stub model, so it measures what the checks let through and says nothing about model quality. The spec (`R6` to `R10`, Properties 15 to 21 in the templates spec and Properties 22 to 28 in the model-steps spec, which numbers its own seven from 22) and [`src/adaption.ts`](src/adaption.ts) hold the rules.

## Results

`npm run proof` replays 200 requests, 30 of them malformed on purpose, as operator sessions of up to 3 round trips over the simulated link (300 baud, 5% drop rate, per-byte fade). The baseline sends the raw source text with no budget, no callsign and no ghost lines. QSOLink runs with a stub agent in place of the model, so the run is offline and repeatable. Values are mean ± standard deviation over 5 seeded runs, from [`proof/results.json`](proof/results.json).

| Measure | Baseline | QSOLink |
|---|---|---|
| Requests answered within 3 round trips | 67.6% ± 0.4% | **98.8% ± 0.6%** |
| Valid requests answered | 79.5% ± 0.5% | **99.5% ± 0.3%** |
| Malformed requests answered | 0.0% ± 0.0% | **94.7% ± 3.0%** |
| Replies within 256 bytes | 72.3% ± 0.9% | **100.0% ± 0.0%** |
| Replies ending with the callsign | 0.0% ± 0.0% | **100.0% ± 0.0%** |
| Longest reply (bytes) | 432 | 256 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.3 ± 0.2 |

QSOLink spends more airtime because it answers the requests the baseline leaves unanswered. Per-template results are in [`proof/results.md`](proof/results.md) and on the [results page](https://qsolink.vercel.app/results).

## Built with Kiro

Kiro built QSOLink and runs it. The specs, steering and agents live in `.kiro/`, and headless `kiro-cli` answers each message. The [Kiro page](https://qsolink.vercel.app/kiro) shows the same parts with the real hook JSON.

| Kiro feature | Repo path and what it does |
|---|---|
| Specs | [`.kiro/specs/qsolink-templates/`](.kiro/specs/qsolink-templates/): EARS requirements, design and tasks, with 26 correctness properties (Properties 22 to 24 cover the radiogram modifiers, 25 and 26 the ghost-line repair), each checked by a fast-check test. One property found three dictionary tokens longer than the words they replace. I fixed the tokens and made the property strict. [`.kiro/specs/keep-gateway-answering/`](.kiro/specs/keep-gateway-answering/) is the spec for the Crew app. [`.kiro/specs/model-steps/`](.kiro/specs/model-steps/) covers the optional model steps and adds seven properties, numbered 22 to 28 in its own design file (33 properties across the two specs); the first run of property 28 found that `QSOLINK_SQUEEZE_MODEL=toString` returned a function from the alias table, now fixed. |
| Hooks | In [`.kiro/agents/qsolink.json`](.kiro/agents/qsolink.json), so they run only for the runtime agent: a template check on the prompt, and byte-budget and Part 97 checks before `send_reply`. Scripts in [`.kiro/hooks/scripts/`](.kiro/hooks/scripts/). |
| Development hooks | [`.kiro/hooks/dev-tests.json`](.kiro/hooks/dev-tests.json): after the agent saves `dict/dictionary.json`, `dict/README.md`, `src/templates.ts` or `src/budget.ts`, a `PostFileSave` hook runs the matching test file through [`dev-test.mjs`](.kiro/hooks/scripts/dev-test.mjs) and reports a failure back to the agent. These hooks run tests and change no files. [`.kiro/hooks/proof-on-save.json`](.kiro/hooks/proof-on-save.json) replays the offline proof set when `src/templates.ts` or `dict/dictionary.json` is saved and prints the share answered within 3 round trips. |
| Steering | [`.kiro/steering/`](.kiro/steering/): product, tech, structure, Part 97 and Crew product rules. The runtime agent loads `part97.md` and `product.md`, plus `dict/README.md`. |
| Skills | [`.kiro/skills/add-template/`](.kiro/skills/add-template/SKILL.md): the steps, taken from the code, for adding a sixth template without breaking the parser, ghost lines, byte budget, Part 97 check, spec, tests, proof set or dictionary. |
| Powers | [`powers/qsolink/`](powers/qsolink/): a power with a `plugin.json` manifest, an `on-air-rules` skill (reply rules and Part 97) and an `mcp.json` that starts the servers in `mcp/`. Install with `kiro-cli powers install ./powers/qsolink` from a checkout. |
| Custom agents | `qsolink` has three MCP servers and nothing else. Shell, file writes and web access are denied. `qsolink-redteam` is told to break the rules, as described above. [`part97-reviewer`](.kiro/agents/part97-reviewer.json) is a read-only development agent that checks the uncommitted diff against `part97.md`, with a hook that supplies the diff. |
| MCP | [`mcp/`](mcp/): small stdio servers for NOAA, aprs.fi and the reply. The reply server also has `send_email` and `store_message`, so the Kiro agent delivers EMAIL and MSG through the same code as the direct agent. |
| Headless CLI | [`src/agents.ts`](src/agents.ts) runs one `kiro-cli` turn per line. A CI job runs a live line and the red-team line when `KIRO_API_KEY` is set. |
| Kiro Crew | [`crew/`](crew/) polls the gateway mailbox every minute on a cron, notifies the owner when the gateway goes down and shows traffic on a dashboard. |
| Property-based tests | `test/*.test.ts` use fast-check for the parser, budget, dictionary, ghost lines, model-step checks and KISS framing. They run under `node:test` through `npm test`. Red-team fuzz tests in `test/fuzz-*.test.ts` send hostile input, oversized and malformed bodies, rate-limit bursts and prototype keys to the parser, the gateway and the server. They found six bugs, all fixed: a JSON body of `null`, a bad percent escape in the URL, a multibyte character split across body chunks, control characters in a line, an agent that returned a non-string, and a weak business-word check. |
| Kiro IDE | Not used. The IDE's own property-test runner was not used either; the properties run with fast-check under `node:test`. |
| Kiro CLI | `kiro-cli` 3.7.0 runs the runtime agent headless and hosts the development agents. |
| Kiro Web | Not used. |
| Kiro Crew (agent and skills) | [`crew/agents/gateway-keeper.json`](crew/agents/gateway-keeper.json), [`crew/skills/poll-mailbox/`](crew/skills/poll-mailbox/SKILL.md) and [`crew/skills/net-log/`](crew/skills/net-log/SKILL.md). Crew 0.13.1 runs them. |
| Not proven inside Kiro | The development hooks in `.kiro/hooks/` and the `part97-reviewer` agent have not been shown to fire inside the Kiro IDE or CLI. Their scripts are tested directly in [`test/hook-scripts.test.ts`](test/hook-scripts.test.ts). |

The live runtime caught three problems the unit tests could not: an agent config the CLI rejected, tool calls headless mode could not approve, and a callsign the agent could not see. See [`docs/live-runs.md`](docs/live-runs.md).

## Kiro Crew app

[`crew/`](crew/) is a [Kiro Crew](https://kiro.dev/docs/crew) app that runs the gateway unattended. A cron script reads `data/inbox/*.txt` every 60 seconds and sends each line to the gateway. Replies land in `data/outbox/`, and every exchange adds one row to a traffic log. A dashboard page in Crew lists the traffic and the ghost lines. When the gateway is down, each failed poll sends a Crew notification. A second cron writes an hourly net log, and a keeper agent reads the status file and the net log once an hour.

Install it from a checkout, with the gateway running:

```sh
kirocrew app install ./crew
kirocrew app enable qsolink-crew
```

`kirocrew app install https://github.com/ashutosh887/qsolink.git --subdirectory crew` installs it from the repository. 

The net log is code, not a model. Once an hour it counts the traffic since its last entry into `data/net-log.jsonl` (messages per template, ghost lines and the ghost-line rate, reply bytes against the byte budget, cached weather replies and the top failure) and writes a plain-text after-action summary to `data/net-log.txt`. The dashboard shows the latest entry. The keeper agent quotes the summary as written. Locally, without Crew, I ran it over seven lines against a gateway with NOAA cut off: it counted 5 answered and 2 ghost lines, 5 of them `CACHED` weather replies. The `net-log` cron inside a Crew gateway has not been run, and only the manifest test covers it. See [`crew/README.md`](crew/README.md#net-log).

The [Crew page](https://qsolink.vercel.app/crew) shows the dashboard, and [`crew/README.md`](crew/README.md) covers configuration and what was verified. The app has 40 of the 337 tests.

## Project layout

```text
src/        gateway: templates, budget, transport, kiss, gateway, agents, deliver, weather, hfask,
            compress, part97, adaption, dict-grow, report, server, cli
mcp/        stdio MCP servers: NOAA, aprs.fi, reply (send_reply, send_email, store_message)
dict/       the published compression dictionary and its rules
proof/      the 200-request set, the runner and results.json
site/       the public pages (React, Vite, Tailwind, shadcn/ui), built to site/dist
crew/       the Kiro Crew app, with its own tests and README
powers/     the Kiro power: on-air rules skill and MCP config
scripts/    ZIP data fetch, dictionary growth, Gemma dataset, training and comparison
test/       node:test and fast-check tests, one file per module
docs/       recorded evidence: live runs, hosted model runs, dictionary growth, Gemma adapter,
            outage replay, KISS transport
api/        the Vercel function for the demo
.kiro/      specs, steering, agents, hooks, skills
```

## Testing

```sh
npm test         # 337 tests: test/*.test.ts and crew/test/*.test.mjs
npm run proof    # the 200-request proof run, writes proof/results.md
```

The tests use `node:test`. Property tests use fast-check and cover the parser, the budget, the compression dictionary, the ghost lines and the model-step checks. CI runs the tests, the proof run and the site build on each push. A separate CI job runs a live Kiro line and the red-team line when `KIRO_API_KEY` is set as a secret.

## Configuration

Copy [`.env.example`](.env.example) to `.env`. Nothing here is committed.

| Variable | Purpose |
|---|---|
| `QSOLINK_CALLSIGN` | Station callsign that ends every reply. Default `N0CALL`. Use your own licensed callsign. |
| `QSOLINK_AGENT` | `direct` answers from the data sources with no model. `kiro` runs one headless Kiro turn per line. |
| `KIRO_API_KEY` | For `kiro-cli` without an interactive login, such as CI. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_MODE` | Byte-budget mode: `hf300` (256 bytes, default), `hf1200` (1024) or `vara` (4096). |
| `QSOLINK_DROP_RATE`, `QSOLINK_FADE_RATE` | Simulated link losses, 0 to 1. Defaults 0.05 and 0.08. |
| `QSOLINK_SMTP_HOST`, `QSOLINK_SMTP_PORT` | SMTP server for `EMAIL:`, such as MailHog on `127.0.0.1` port `1025` (the default port). Unset: EMAIL is acknowledged only. |
| `QSOLINK_MAILBOX` | JSON-lines file for `MSG:`, such as `data/mailbox.jsonl`. Unset: MSG is acknowledged only. `GET /api/report` also reads it. |
| `QSOLINK_TRAFFIC` | JSON-lines traffic log that `GET /api/report` reads. Default `data/traffic.jsonl`. |
| `QSOLINK_WX_CACHE` | Optional JSON file that keeps the last good forecast per ZIP across restarts. The in-memory cache works without it. |
| `QSOLINK_HOOK_LOG` | Optional file. Each hook decision is appended as one JSON line. |
| `QSOLINK_TRANSPORT` | Unset: the simulated link. `kiss`: also send each signed reply to a TNC over KISS. Needs a licensed `QSOLINK_CALLSIGN`. See [`docs/kiss-transport.md`](docs/kiss-transport.md). |
| `QSOLINK_KISS_HOST`, `QSOLINK_KISS_PORT` | TNC address for the KISS transport. Defaults `127.0.0.1` and `8001`. |
| `ADAPTION_API_KEY`, `QSOLINK_ADAPTION` | Model steps run only when the key is set and `QSOLINK_ADAPTION=1`. |
| `QSOLINK_ADAPTION_PER_IP_HOUR` | Model-step requests one IP may make per hour. Default 3. |
| `QSOLINK_ADAPTION_GLOBAL_HOUR` | Model-step requests one server process allows per hour. Default 30. |
| `QSOLINK_ADAPTION_DAILY` | Model-step requests one server process allows per 24 hours. Default 100. |
| `QSOLINK_SQUEEZE_MODEL` | Squeeze model. Unset: `glm-5.3-flash`. `gemma`: hosted `gemma-4-31b-it`. Any other value is used as a model id. |

The server accepts 20 lines a minute per IP.

## API

- `POST /api/key` takes `{ "line": "WX:97035" }` and returns the simulated exchange: the uplink, the gateway reply, the downlink, a timeline and the `decisions` array.
- `GET /api/report` returns a markdown after-action report ([`src/report.ts`](src/report.ts)). It counts lines per template, the ghost-line rate, Part 97 refusals and replies that fit the byte budget, and lists the ICS-213 header fields of stored messages. Each line is at most 120 bytes and the last line is `73 DE <callsign>`. `?limit=` sets how many of the newest traffic rows to read (default 200, at most 1000). The Crew poller writes the traffic log. Missing files give an empty report. The endpoint runs on the local server. The Vercel demo function serves `/api/key` only.

## FCC Part 97

- **§97.119(a)**: every reply ends with the station callsign. A hook and the gateway code both enforce it.
- **§97.113(a)(2)-(3)**: business traffic is refused with `ERR:PART97:NO BUSINESS TRAFFIC`.
- **§97.113(a)(4)** and **§97.309(a)(4)**: no encoding that obscures meaning, and any publicly documented technique is allowed. The compression dictionary is published in [`dict/`](dict/) and changes only through a commit, so anyone can expand a reply.
- **§97.113(a)(5)**: QSOLink is for emergencies and for when the internet is down. Regular traffic that other services carry belongs on those services.

## Limits

- The radio link is simulated. [`src/transport.ts`](src/transport.ts) models 300 baud with drops and fades and reports airtime. Nothing transmits on air unless you set `QSOLINK_TRANSPORT=kiss` on a station you are licensed to operate. The KISS code has not been tested against a real TNC or radio.
- The outage replay measurement uses a NOAA stand-in. It proves the replay path, not NOAA uptime.
- The proof run uses a stub agent and stub source text. It measures the gateway's parsing, budget fit, signing and ghost lines. It does not measure model answers or live data.
- Kiro CLI V3 cannot block on the template hook, so the hook can only tell the agent to send the ghost line. The gateway code parses the line before it calls any agent and sends the ghost line itself.
- EMAIL goes to MailHog in the demo. No real mail is sent. The public page delivers neither EMAIL nor MSG.
- `POS:` needs an aprs.fi key. Without one it answers with a ghost line.
- The model steps on the public site are capped per instance, not per site. The Gemma adapter is trained but not served or measured, so no adapter is in use.
- The default callsign `N0CALL` is a placeholder. Transmitting needs a licence and your own callsign.

## Credits

Forecasts and alerts from the [NOAA National Weather Service](https://www.weather.gov). Station positions courtesy of [aprs.fi](https://aprs.fi). HFAsk answers from [Wikipedia](https://en.wikipedia.org) (CC BY-SA), linked in each reply. ZIP coordinates from the US Census Bureau Gazetteer. Licence counts from FCC data via ARRL. Model steps call a hosted model API when you configure one.

## Licence

MIT. See [LICENSE](LICENSE).
