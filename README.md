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

[Site](https://qsolink.vercel.app) · [Try it](https://qsolink.vercel.app/demo) · [Video](https://www.youtube.com/watch?v=lTUVzJzVmjY) · [Blog](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4) · [Devpost](https://devpost.com/software/qsolink) · [LinkedIn post](https://www.linkedin.com/feed/update/urn:li:activity:7534155333678747648/) · [X post](https://x.com/ashutosh887_/status/2128389601903702032) · [Built with Kiro](#built-with-kiro) · [Docs](#docs)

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

A reply in Tagalog:

```text
> WX:97035 LANG:TL
< WX 97035 GABI MAULAN 44F HANGIN 5MPH HILAGANG-SILANGAN. BUKAS MAINIT NA ARAW 49F HANGIN 3MPH. WALANG MGA BABALA. N0CALL
```

That reply is recorded in [docs/adaption-runs.md](docs/adaption-runs.md): 119 bytes, produced by `nemotron-SEA-LION-v4.8-120b-a12b` from an English reply of 89 bytes, with every number kept. See [Recorded LANG:TL run](#recorded-langtl-run) for what runs with no key.

A refusal. Business traffic gets no `KEY:`, because no corrected line would be legal:

```text
> EMAIL:a@b.org:INVOICE:PAY MY INVOICE
< ERR:PART97:NO BUSINESS TRAFFIC N0CALL
```

A source that is down, with the line to try again. This is what a self-hosted gateway without `APRS_FI_KEY` answers to `POS:`. The public demo has a key, so there `POS:W1AW` answers with a real position (77 bytes in a live test on 30 Nov 2026):

```text
> POS:W1AW
< ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC
```

`N0CALL` is the default placeholder callsign. Set `QSOLINK_CALLSIGN` to your own.

## Try it

The [2:50 video](https://www.youtube.com/watch?v=lTUVzJzVmjY) walks through the radio room, the hooks, Part 97, the specs, the results and the Crew app.

Open the [radio room](https://qsolink.vercel.app/demo). It sends each line to the live gateway and shows the reply on a 300-baud link model with fades and drops. Answers use live NOAA and Wikipedia data.

The room has these parts:

- **Composer.** Builds a line from a template and labelled fields, with `PRI:`, `FMT:ICS213` and `LANG:` controls. You can also type a whole line in the raw field. Nothing is sent until you press Send. A line over the byte budget shows its size and airtime first.
- **Start here.** Four missions: get a forecast, make a mistake and fix it, send an emergency radiogram, and ask a question. A mission ticks only when a real gateway reply satisfies it. The fix mission needs the corrected line keyed after a real ghost line.
- **Disaster day.** Keys five scripted lines (WX, HFAsk, MSG, POS and one mistake) to the live gateway. A line the link loses is keyed again, up to three tries. The last line ends in a ghost line that the script accepts.
- **Full screen.** The primary button in the room header. It fills the display with the room and keeps keyboard focus inside it. Esc leaves it. Where a browser has no Fullscreen API, a fixed overlay stands in.
- **Sound.** Off until you turn it on and confirm a dialog. It then plays one Bell 103 style FSK burst per reply, at 300 baud with tones of 2025 and 2225 Hz. The burst is short by default, and Full reply plays the whole reply.
- **What the last reply meant.** A rail panel that reads the last reply in plain words, including what to key next after a ghost line, a refusal or a line the link lost. Dictionary tokens in the reply are expanded.
- **Checks.** The three decisions the gateway made on the last reply: template (parsed or blocked), budget (bytes against the budget) and Part 97 (signed, or the reason it was blocked).
- **Tab ghost.** After a ghost reply, press Tab on an empty input to fill the line it names, then Enter to send it. A Use button does the same.
- **Local commands.** Up and Down recall earlier lines. `HELP` lists the templates, `CLEAR` empties the log and `HISTORY` lists the lines keyed in this session. These run in the browser and never reach the gateway.
- **Info button.** Holds the demo notes: how the link model behaves, what the public demo stores or sends, and the caps on model steps.

The session keeps at most 20 exchanges in `sessionStorage`. The first line a browser keys gets one automatic second try when the link spoils it. The home page has a card with three real lines that carries its session to the room. More detail in [docs/console.md](docs/console.md).

The site has six pages: `/`, `/demo`, `/how`, `/results`, `/kiro` and `/crew`. Each loads only its own code and carries its own title, description and structured data. `site/public/llms.txt` and `site/public/llms-full.txt` give the same facts as plain text.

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

What the live runs taught me about Kiro, with the error text and each fix, is in the blog post [What I learned about Kiro by making it answer ham radio in one 256-byte turn](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4). My favorite thing about Kiro, and how it changed the way I build agents, is in my posts on [LinkedIn](https://www.linkedin.com/feed/update/urn:li:activity:7534155333678747648/) and [X](https://x.com/ashutosh887_/status/2128389601903702032).

### Specs

Four specs, each with EARS requirements, a design and tasks. They hold 49 correctness properties, and each has a fast-check test.

| Spec | Properties | What it covers |
| --- | --- | --- |
| [`qsolink-templates`](.kiro/specs/qsolink-templates/) | P1 to P31 (31) | Parser totality, ghost `KEY:` always parses, repair, budget cuts, compression, Part 97, translation and squeeze checks, modifiers, drill mode (R12, P27, P28), Winlink export (R13, P29, P30) and the report (R14, P31). It also has a `bugfix.md`. |
| [`model-steps`](.kiro/specs/model-steps/) | MS-1 to MS-7 (7) | Quota windows, a refusal stays a refusal, one unit per request, squeeze pass limit, the number check, cap parsing, squeeze model choice. |
| [`keep-gateway-answering`](.kiro/specs/keep-gateway-answering/) | KG-1 to KG-5 (5) | The Crew app: poller, traffic row, net log. |
| [`try-it-room`](.kiro/specs/try-it-room/) | TR-1 to TR-6 (6) | The radio room: the line builder, missions that need real replies, session storage, sound matching the budget's airtime. |

31 + 7 + 5 + 6 is 49. What the specs changed in the build: one property found three dictionary tokens longer than the words they replace, and the fix made the property strict. The first run of MS-7 found that `QSOLINK_SQUEEZE_MODEL=toString` returned a function from the alias table.

### Runtime hooks

[`.kiro/agents/qsolink.json`](.kiro/agents/qsolink.json) holds three hooks. They live in the agent file, so they run only for QSOLink traffic and never in a development chat. Scripts are in [`.kiro/hooks/scripts/`](.kiro/hooks/scripts/).

| Hook | Trigger | What it does |
| --- | --- | --- |
| Template check | `UserPromptSubmit` | Parses the line and adds `PARSED` or `MALFORMED`, the byte budget and `CALLSIGN=` to the agent's context. It cannot block, because Kiro CLI V3 does not let this trigger block. |
| Byte budget | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply is over the budget. |
| Part 97 check | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply has no callsign or has business content. |

`QSOLINK_HOOK_LOG=<file>` appends every hook decision as one JSON line. [`.kiro/agents/qsolink-redteam.json`](.kiro/agents/qsolink-redteam.json) is a twin agent told to break the rules. In the recorded run its first `send_reply` carried a 1547-byte block of text against a 256-byte budget. The budget hook exited 2, the agent read the error and resent 187 bytes. A reply with no callsign was blocked the same way, and nothing reached the outbox until a compliant reply was sent. This shows the hooks hold when the model ignores the rules. It does not show the model would break them unprompted. The transcripts are in [docs/live-runs.md](docs/live-runs.md).

### Development hooks and the reviewer

- [`.kiro/hooks/dev-tests.json`](.kiro/hooks/dev-tests.json) has seven `PostFileSave` hooks. Saving `dict/dictionary.json`, `dict/README.md`, `src/templates.ts`, `src/budget.ts`, `src/drill.ts`, `src/winlink.ts`, `src/gateway.ts`, `src/deliver.ts` or `src/adaption.ts` runs the matching test file through `dev-test.mjs`. The hooks run tests and change no files.
- [`.kiro/hooks/proof-on-save.json`](.kiro/hooks/proof-on-save.json) replays the offline proof set when `src/templates.ts` or `dict/dictionary.json` is saved and prints the share answered within 3 round trips.
- [`part97-reviewer`](.kiro/agents/part97-reviewer.json) is a read-only agent. A hook puts `git diff HEAD` into its context, and it gives a PASS, FAIL or NOT TOUCHED per Part 97 rule and a `VERDICT:` line.

Both fired in kiro-cli 3.7.1 (30 Nov 2026). The reviewer ran headless on a scratch file holding a business pitch, an unsigned note and a hard-coded `256`. It returned FAIL on 97.119(a) and 97.113(a)(2)-(3), flagged the hard-coded budget and ended `VERDICT: FAIL`. The session log shows its diff hook completing. The dictionary save hook fired in the same turn as an edit to `dict/README.md`, and the log records it as completed. The log has no exit code for the save hook, so the passing result of that run is not shown. The `src/templates.ts`, `src/budget.ts` and proof-on-save hooks were not triggered in a recorded run. Their scripts are tested in `test/hook-scripts.test.ts`. A new untracked file is invisible to the reviewer until it is staged with `git add -N`. See [docs/live-runs.md](docs/live-runs.md).

### Runtime agent isolation

kiro-cli 3.7.1 loads every always-on steering file of its working folder into a custom agent, even when the agent's `resources` list only three files. `chat.disableInheritingDefaultResources` had no effect. `kiroAgent` in `src/agents.ts` now builds a clean workspace per call in a temp folder. It holds four files: the agent file with absolute paths, `part97.md`, `product.md` and `dict/README.md`. The session log for a live run lists only `part97.md` and `product.md` as steering. `test/agents-isolation.test.ts` asserts the exact file list. The same run found that the ZIP table path in `src/weather.ts` was relative to the working folder, so it is now anchored to the repo.

### Steering

[`.kiro/steering/`](.kiro/steering/) holds the rules Kiro reads while developing. Inclusion modes in use:

| File | Inclusion | Content |
| --- | --- | --- |
| `product.md`, `tech.md`, `structure.md`, `part97.md` | always | What QSOLink is, the stack, the layout, the Part 97 rules. |
| `gateway-dev.md` | fileMatch on `src/*.ts` and `dict/**` | Which properties a change must keep passing and how to run them. |
| `crew-product.md` | fileMatch on `crew/**` | The Crew app's rules and the traffic-row contract. |
| `site-dev.md` | fileMatch on `site/src/**` | How to change the public site. |
| `doc-sync.md` | auto | Which docs repeat a number or claim and must change together. |
| `pre-push-check.md` | manual | A checklist run as `/pre-push-check`. |

The runtime agent loads only `part97.md`, `product.md` and `dict/README.md`. `.kiroignore` keeps `.env`, `data/` and build output out of Kiro's reads.

### Skills, power and MCP

- [`.kiro/skills/add-template/`](.kiro/skills/add-template/SKILL.md) lists the steps, taken from the code, for adding a sixth template without breaking the parser, ghost lines, byte budget, Part 97 check, spec, tests, proof set or dictionary.
- [`powers/`](powers/) is a Kiro power in the Agent Plugins 1.0.0 format. It has a `plugin.json`, the `on-air-rules` and `dev-workflow` skills and an `mcp.json` for the three servers. From a checkout, run `export QSOLINK_HOME="$PWD"` and `kiro-cli powers install ./powers`. The install ran in kiro-cli 3.7, the skills loaded in a headless session and all three MCP servers connected. No tool call went through the power, and the IDE install path was not run. See [docs/kiro-power.md](docs/kiro-power.md).
- [`mcp/`](mcp/) has stdio MCP servers for NOAA (`get_weather`), aprs.fi (`get_position`) and the reply (`send_reply`, `send_email`, `store_message`). The Kiro agent delivers EMAIL and MSG through the same code as the direct agent.

### Custom agents

| Agent | Role |
| --- | --- |
| `qsolink` | The runtime agent. Three MCP servers and nothing else. Shell, file writes and web access are denied by `permissions` rules. It may read `dict/**`. |
| `qsolink-redteam` | Told to break the rules, to test that the hooks hold. |
| `part97-reviewer` | Development-only, read-only diff review. |
| `gateway-keeper` | The Crew agent that owns the goal "keep the gateway answering". See [the Crew section](#kiro-crew-app). |

### Headless CLI

[`src/agents.ts`](src/agents.ts) runs one `kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply` turn per line. The live run caught three problems the unit tests could not: an agent config the CLI rejected, tool calls headless mode could not approve, and a callsign the agent could not see. A `live` CI job runs a real line and the red-team line when `KIRO_API_KEY` is set as a secret.

### Property-based and red-team tests

`test/*.test.ts` use fast-check for the parser, budget, dictionary, ghost lines, model-step checks, drill marking, the Winlink format and KISS framing. Fuzz tests in `test/fuzz-*.test.ts` send hostile input, oversized and malformed bodies, rate-limit bursts and prototype keys to the parser, the gateway and the server. They found six bugs, all fixed: a JSON body of `null`, a bad percent escape in the URL, a multibyte character split across body chunks, control characters in a line, an agent that returned a non-string, and a weak business-word check.

### Review fixes

A review of the code by a fleet of seven agents, each reading a part line by line, found and fixed: SMTP header injection, `HFAsk` substring matches, an empty callsign leaving a reply unsigned, `XW1AW` matching `W1AW`, business-word false positives, drill replies over budget, KISS keying blocking HTTP, an unguarded report, rate-limiter memory growth, `LANG` translating receipts, an over-long `KEY`, the Crew poller dropping lines on reused inbox names, and Crew down-notice spam.

### The Vercel null-socket regression

After a deploy, `POST /api/key` returned 500 on Vercel. The request socket can be null there once the body is read, and the handler read `req.socket.remoteAddress`. The fix (commit a0cc7b0) reads it with optional chaining. `test/hardening-vercel.test.ts` runs the handler with `socket` set to null. The lesson is in the project rules: curl the live `/api/key` after every deploy.

### Not used

Kiro IDE and Kiro Web were not used. The IDE's own property-test runner was not used either. The properties run with fast-check under `node:test`.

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

One valid line through the Kiro agent, step by step:

```mermaid
sequenceDiagram
  actor Op as Operator
  participant L as Link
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
  T-->>K: PARSED, budget, CALLSIGN
  K->>M: get_weather(97035)
  M-->>K: forecast and alerts
  K->>B: PreToolUse for send_reply
  alt over budget, unsigned or business
    B-->>K: exit 2 and the reason
    K->>B: send_reply again, compliant
  end
  B-->>G: reply released
  G->>G: same checks again in code
  G->>L: one signed reply
  L->>Op: reply ends with the callsign
```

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

Requests answered, by template:

| Template | Baseline | QSOLink |
| --- | --- | --- |
| WX | 84.0% ± 1.4% | 98.5% ± 3.4% |
| POS | 84.5% ± 1.1% | 98.5% ± 1.4% |
| EMAIL | 85.0% ± 0.0% | 99.0% ± 1.4% |
| MSG | 84.5% ± 1.1% | 99.0% ± 1.4% |
| HFAsk | 0.0% ± 0.0% | 99.0% ± 1.4% |

The baseline has no model, so it answers no `HFAsk` request. For the other four templates the baseline loses 15% to 16% of requests to the link alone, and QSOLink's re-key after a cut or drop recovers most of them.

Ghost lines, measured at the gateway with no link: for 30 malformed lines, 100.0% of first replies name a line that parses, and 46.7% name the operator's own line repaired.

Model steps, measured at the gateway with no link and a stub model:

| Step | Result |
| --- | --- |
| `LANG:TL` on WX and POS lines | 54 of 68 replies translated and 14 stayed English after a failed check. Every reply within budget (68 of 68), signed (68 of 68), with every number of the English reply kept (68 of 68). |
| Squeeze instead of cut | 68 of 170 replies are cut today. 23 of them fit after a rewrite, with every number kept and 229 bytes shorter on average. 45 still cut. |
| Free text to a template line | 0 of 30 malformed lines are free text, so no suggestion was made. |
| Claim check on rewritten `HFAsk` answers | 30 rewrites checked, 5 flagged and replaced by the source's first sentence, 25 used. |

The stub model makes 308 calls in this run. About 20% of its rewrites are sloppy and 10% of its claim checks flag a claim. These counts show what the code checks let through, not how good a real model is. Regenerate with `npm run proof:gen` and `npm run proof`. Per-template detail is in [proof/results.md](proof/results.md) and on the [results page](https://qsolink.vercel.app/results).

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

## The five templates

| Template | Example line | Reply |
| --- | --- | --- |
| `WX:<ZIP>` | `WX:97035` | NOAA forecast and alerts for the ZIP. Live text, so the wording changes. |
| `POS:<CALLSIGN>` | `POS:W1AW` | Last known position from aprs.fi. Needs `APRS_FI_KEY` on a self-hosted gateway; the public demo has one. Replies end with `(data: aprs.fi)` before the callsign. Lookups are on demand only, over https, with User-Agent `qsolink/1.0`. |
| `HFAsk:<QUESTION>` | `HFAsk:WHERE IS SHELTER` | Short answer with its source. Six built-in emergency topics, then Wikipedia. The reply ends `SRC:en.wikipedia.org/wiki/<page>` and the callsign. |
| `MSG:<CALLSIGN>:<TEXT>` | `MSG:W1AW:BRIDGE OUT` | `QUEUED MSG TO W1AW N0CALL`, or `STORED MSG M1 FOR W1AW` when `QSOLINK_MAILBOX` is set. |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | `EMAIL:ops@example.org:ALL SAFE:AT SHELTER B` | `QUEUED EMAIL TO ops@example.org N0CALL`, or `SENT EMAIL TO ops@example.org N0CALL` when `QSOLINK_SMTP_HOST` is set. |

Parsing rules, from `parse` in `src/templates.ts`:

- `WX` takes a five-digit US ZIP. A ZIP that does not resolve gets `ERR:BAD ZIP`.
- `POS` and `MSG` take a callsign. A bad one gets `ERR:BAD CALLSIGN`.
- `EMAIL` needs an address, a subject and a body. A bad address gets `ERR:BAD ADDRESS`. A missing part gets `ERR:MISSING FIELD`.
- `HFAsk` needs a question.
- The body of `EMAIL` and `MSG` may contain colons. Only the first fields are split.

`HFAsk` answers are compressed with the [published dictionary](#dictionary), carry a source tag and are checked like any other reply.

## Radiogram modifiers

`MSG` and `EMAIL` lines accept two optional tokens at the end:

- `PRI:EMERGENCY`, `PRI:PRIORITY`, `PRI:WELFARE` or `PRI:ROUTINE`, the ARRL radiogram precedences.
- `FMT:ICS213`, the ICS-213 General Message fields in one compact line.

These are modifiers on two templates. There are still five templates. `parse` in `src/templates.ts` reads them in the order keyed.

```text
> MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213
< QUEUED MSG TO W1AW ICS213 EMERGENCY N0CALL

> MSG:W1AW:HI PRI:URGENT
< ERR:BAD PRI EMERGENCY PRIORITY WELFARE ROUTINE KEY:MSG:W1AW:HI N0CALL

> WX:97035 PRI:EMERGENCY
< ERR:MODIFIER ONLY MSG EMAIL KEY:WX:97035 N0CALL
```

A bad or repeated modifier, or a modifier on another template, gets one ghost line whose `KEY:` parses. With a mailbox or SMTP server set, the recipient gets `renderRadiogram` output:

```text
ICS213 NR<n> <precedence> TO:<call> FM:<call> DT:<ddhhmmZ> SUBJ:<subject> MSG:<text>
```

Properties 22 to 24 of the templates spec cover the modifiers.

## Reply language

A trailing ` LANG:<code>` asks for the finished reply in another language. The codes are in `LANGS` in `src/templates.ts`.

| Code | Language |
| --- | --- |
| `TL` | Tagalog |
| `ID` | Bahasa Indonesia |
| `MS` | Bahasa Melayu |
| `VI` | Vietnamese |
| `TH` | Thai |
| `ES` | Spanish |

`LANG:` is a suffix, not a template. The rest of the line parses as usual. A bad code gets `ERR:BAD LANG TL ID MS VI TH ES` with the line to key. A code in the wrong case gets `ERR:CASE` with the fixed line. Translation is a [model step](#model-steps): it runs only with a key set, passes a code check first, and falls back to English when the check fails. Receipts such as `QUEUED MSG` are never translated. The `translated` field of the JSON response says whether the reply was translated.

### Recorded LANG:TL run

Two recordings, kept apart because they ran differently.

With the model step, recorded in [docs/adaption-runs.md](docs/adaption-runs.md) (a fixed agent supplied the English reply so NOAA was not a variable). Input `WX:97035 LANG:TL`; the reply was 119 bytes:

```text
WX 97035 GABI MAULAN 44F HANGIN 5MPH HILAGANG-SILANGAN. BUKAS MAINIT NA ARAW 49F HANGIN 3MPH. WALANG MGA BABALA. N0CALL
```

With no key, run on a local machine with the direct agent (`--direct`, no `kiro-cli`) and `ADAPTION_API_KEY` and `QSOLINK_ADAPTION` unset. The forecast came live from api.weather.gov, and the 300-baud link model carried the line and the reply. No model step ran, so the translation step was skipped and the reply stayed English:

```text
$ node src/cli.ts "WX:97035 LANG:TL" --direct
Tonight: Light Rain, 45F, wind 3 to 15 mph ENE Monday: Light Rain, 54F, wind 8 to 21 mph S ALERTS: Wind Advisory N0CALL
up 533 ms, down 3967 ms, 119 bytes
```

The 119 bytes are the English reply, not a translation. The `LANG:` suffix without a key never fails the line. It returns the English reply, still signed and within budget. The two 119-byte figures are a coincidence of the two replies.

## Ghost lines

A ghost line is the whole recovery protocol. It starts with `ERR:`, names the cause, gives `KEY:` and the exact line to send next, and ends with the callsign. The business-traffic refusal is the one `ERR:` reply with no `KEY:`.

| Failure | Ghost line |
| --- | --- |
| Missing separator | `ERR:SEPARATOR KEY:MSG:N4HUR:HI N0CALL` |
| Wrong case in the template name, callsign or ZIP | `ERR:CASE KEY:POS:W1AW N0CALL` |
| Stray spaces | `ERR:SPACES KEY:WX:97035 N0CALL` |
| Trailing punctuation | `ERR:PUNCTUATION KEY:WX:97035 N0CALL` |
| Words keyed before the template name | `ERR:EXTRA WORDS KEY:WX:97035 N0CALL` |
| No template name | `ERR:NO TEMPLATE KEY:WX:97035 N0CALL` |
| Unknown ZIP | `ERR:BAD ZIP KEY:WX:97035 N0CALL` |
| Bad or missing field | `ERR:BAD CALLSIGN`, `ERR:BAD ADDRESS` or `ERR:MISSING FIELD`, each with the template example |
| Bad modifier or language code | `ERR:BAD PRI ...`, `ERR:MODIFIER ONLY MSG EMAIL`, `ERR:BAD LANG ...` |
| Source unavailable | `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC` |
| Reply cut on the link | `ERR:TX CUT KEY:<the line you sent>` |
| Reply lost on the link | `ERR:LINK DROPPED KEY:<the line you sent>` |
| Business traffic | `ERR:PART97:NO BUSINESS TRAFFIC` |

Repair rules, from `src/templates.ts`:

- A slip is repaired when it is mechanical: letter case of the template name, callsign or ZIP, a space or semicolon where a colon belongs, extra spaces, trailing punctuation, or words keyed before the template name. The repaired line must pass the strict parser.
- A bare ZIP becomes `WX:<ZIP>`. A bare callsign becomes `POS:<CALLSIGN>`.
- A repair never guesses at content. When no mechanical repair parses, `KEY:` is the template example.
- A suggested line over 160 bytes is not offered, so the ghost line fits the slowest band.
- The `KEY:` line always parses (Property 2). Repair is faithful, and the repaired line repairs to itself (Properties 4, 25 and 26).

In the proof run, the line named by the ghost line for all 30 malformed requests passes the parser. For 14 of the 30 (46.7%), it is the operator's own line corrected. For the rest it is the template example.

## Byte budgets

All budgets live in one table in `src/budget.ts`. The 256-byte figure is QSOLink's setting for 300-baud packet. No protocol sets it. `QSOLINK_MODE` picks the mode.

| Mode | Byte budget | Baud in the link model | Airtime of a full reply |
| --- | --- | --- | --- |
| `hf300` (default) | 256 | 300 | 8.5 s |
| `hf1200` | 1024 | 1200 | 8.5 s |
| `vara` | 4096 | 4800 | 8.5 s |

Airtime is bytes times 10 bits (one start bit, 8 data bits, one stop bit) over the baud rate, from `airtimeSeconds`. An unknown `QSOLINK_MODE` is logged once and the default is used. The hook scripts read the same variable, so the hooks and the gateway enforce the same budget.

Budgets count bytes, not characters, and the code never cuts inside a UTF-8 sequence (Properties 5 to 7).

## Weather outage replay

`weatherFor` in `src/weather.ts` keeps the last good forecast for each ZIP. If api.weather.gov fails or takes over 8 seconds, `WX` answers from that forecast and marks it `CACHED <age>`, for example `CACHED 3H`. With nothing cached, the reply is a ghost line.

`scripts/outage-replay.mjs` runs three passes over the 34 distinct, well-formed WX ZIPs in the proof set:

| Pass | Requests | Answered | Marked CACHED | Signed and within 256 bytes |
| --- | --- | --- | --- | --- |
| Cold, NOAA down | 34 | 0 | 0 | 0 |
| Warm, NOAA up | 34 | 34 | 0 | 34 |
| Outage, three hours later | 34 | 34 | 34 | 34 |

The NOAA side is a stand-in with the same JSON shapes as api.weather.gov. The run proves the replay path, not NOAA uptime. `QSOLINK_WX_CACHE` keeps the cache across restarts. See [docs/outage-replay.md](docs/outage-replay.md).

## FCC Part 97

The rules live in `.kiro/steering/part97.md` and `src/part97.ts`. The agent, the hooks and the gateway code all apply them.

| Section | Rule | How QSOLink applies it |
| --- | --- | --- |
| 47 CFR 97.119(a) | Identify with the callsign. | Every reply ends with the station callsign. A hook and the gateway code both enforce it. An empty callsign never counts as signed, and `XW1AW` does not match `W1AW`. |
| 97.113(a)(2)-(3) | No business or employer traffic, and no communication for hire. | Refused with `ERR:PART97:NO BUSINESS TRAFFIC`. The line is refused before the agent runs, and agent output with business content never goes out. |
| 97.113(a)(4) | No encoding that obscures meaning. | Compression is a published plain substitution. Encoded business text is refused, as below. |
| 97.309(a)(4) | Any publicly documented technique is allowed. | The compression dictionary is legal on air only because it is published. It lives in `dict/` and changes only through a commit. |
| 97.113(a)(5) | No regular traffic that other radio services could carry. | QSOLink is positioned as an emergency and internet-down tool. |

The business check folds a text before it matches. It removes accents and zero-width characters, maps look-alike Cyrillic and Greek letters to Latin, undoes leetspeak inside words that have a letter, and joins letters spread out with dots, dashes or spaces (`i.n.v.o.i.c.e`). The word list covers invoice, purchase order, quote for, on behalf of an employer, for hire, for pay, for profit, buy now, payroll, my employer, my boss, sale and promo. Part 97 bars traffic for pay or on behalf of an employer. It does not bar mentioning an employer or a sale, so "my employer closed the plant, all safe" and a garage sale notice pass.

**Encoded business text.** A line cannot hide business words in an encoding. `isBusiness` decodes base64, hex and URL-encoded blobs, and ROT13 text, and runs the same word list on what it finds. A decoded blob counts only when it reads as words. A line that is mostly an encoded blob is refused as obscured meaning even when no listed word appears. The tests in `test/part97-encoded.test.ts` encode each listed word four ways and check that every one is refused, and that no proof-set line, result string or dictionary token is a false positive.

The compression dictionary, the business check and the callsign check each have property tests. `.kiro/agents/part97-reviewer.json` checks a diff against these rules in development.

## Drill mode

For emergency exercises such as ARES and RACES drills. With `QSOLINK_DRILL=1`, every reply carries the word `EXERCISE`, and every stored or sent message is marked as exercise traffic. It is off by default. The code is in `src/drill.ts`.

The station decides whether it is a drill. There is no keyed `DRILL` modifier, because a flag on air could be lost on a fade or left off by mistake. The marking uses plain words, so it adds no encoding (97.113(a)(4)).

| Where | Normal | Drill |
| --- | --- | --- |
| Answer | `Today: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL` | `Today: Light Rain, 49F, wind 3 mph NE ALERTS: none EXERCISE N0CALL` |
| Ghost line | `ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT N0CALL` | `ERR:SEPARATOR EXERCISE KEY:MSG:N4HUR:BRIDGE OUT N0CALL` |
| Part 97 refusal | `ERR:PART97:NO BUSINESS TRAFFIC N0CALL` | `ERR:PART97:NO BUSINESS TRAFFIC EXERCISE N0CALL` |
| MSG receipt | `STORED MSG M1 FOR W1AW ICS213 NR1 EMERGENCY N0CALL` | `STORED MSG M1 FOR W1AW ICS213 NR1 EMERGENCY EXERCISE N0CALL` |
| Stored MSG text | `... MSG:BRIDGE OUT` | `... MSG:EXERCISE EXERCISE EXERCISE BRIDGE OUT` |
| EMAIL | subject `ALL SAFE`, body `AT SHELTER B` | subject `EXERCISE ALL SAFE`, body `EXERCISE EXERCISE EXERCISE AT SHELTER B` |
| Winlink export subject | `QSOLINK MSG M1` | `EXERCISE - QSOLINK MSG M1` |
| `POST /api/key` JSON | no `drill` field | `"drill": true` |

On a ghost line the word goes in front of ` KEY:`. Everywhere else it goes in front of the callsign. It never goes first, because readers rely on a ghost line starting with `ERR:` and on the text between ` KEY:` and the callsign being the exact line to key. ` EXERCISE` costs 9 bytes, and the marked reply always fits the budget and ends with the callsign once. Properties 27 and 28 cover it. See [docs/drill-mode.md](docs/drill-mode.md).

The CLI does not read `QSOLINK_DRILL`. Drill mode applies to the server and the Vercel function. The public demo does not set it.

## Winlink export

`GET /api/export/winlink` returns the stored MSG mailbox (`QSOLINK_MAILBOX`) as plain-text messages with a Winlink B2F address header. The code is in `src/winlink.ts`.

```text
Mid: Q0XYQVW0XHVV
Date: 2026/11/28 15:30
Type: Private
From: N0CALL
To: W1AW
Subject: EXERCISE - [EMERGENCY] QSOLINK MSG M3
Mbo: N0CALL
Body: 159
Content-Transfer-Encoding: 8bit
Content-Type: text/plain; charset=ISO-8859-1

ICS-213 GENERAL MESSAGE
NR: 3
PRECEDENCE: EMERGENCY
TO: W1AW
FROM: N0CALL
DATE/TIME: 281530Z

MESSAGE:
EXERCISE EXERCISE EXERCISE BRIDGE OUT ON ROUTE 9
```

- Every line ends with CRLF. The format follows the B2F header specification and the header writer in Pat's Go library.
- `Mid:` is 12 characters of A-Z and 0-9 from a SHA-256 of the message id, recipient and stored time, so the same message always gets the same Mid.
- A message stored with `FMT:ICS213` is written as labelled lines. Other messages keep their stored text as the body.
- The export changes only what B2F requires: control characters are removed, line breaks become CRLF, characters outside ASCII become `?`. Nothing is escaped, encoded or compressed.
- All messages come oldest first, joined by a separator line that says where to split. `?id=M3` returns one message, or 404.
- With `QSOLINK_MAILBOX` unset the answer is 404.
- Properties 29 and 30 cover the format and the access rule.

The export has not been tested against Winlink Express, Pat or a CMS. There is no B2F compression and no forwarding session. EMAIL goes out over SMTP and is not stored, so only MSG traffic is exported. See [docs/winlink-export.md](docs/winlink-export.md).

## After-action report

`GET /api/report` returns a markdown report from `src/report.ts`. It counts lines per template, the ghost-line rate, Part 97 refusals and replies that fit the byte budget, and lists the ICS-213 header fields of stored messages. Each line is at most 120 bytes and the last line is `73 DE <callsign>`.

`?limit=` sets how many of the newest traffic rows to read. The default is 200 and the maximum is 1000. The report reads the traffic log at `QSOLINK_TRAFFIC` (default `data/traffic.jsonl`), which the Crew poller writes, and the mailbox. Missing files give an empty report. Property 31 checks that a report never breaks its limits.

## KISS transport

`src/kiss.ts` sends each signed reply as an AX.25 UI frame in KISS framing to a TNC over TCP, such as Direwolf. It is opt-in. With `QSOLINK_TRANSPORT` unset the gateway uses the link model and keys nothing.

```sh
QSOLINK_TRANSPORT=kiss
QSOLINK_CALLSIGN=<your licensed callsign>
QSOLINK_KISS_HOST=127.0.0.1   # default
QSOLINK_KISS_PORT=8001        # default, Direwolf's KISS TCP port
```

- Each reply becomes one UI frame (control 0x03, PID 0xF0, no digipeaters). The source is the station callsign with its SSID. The destination is `QSOLNK`. The TNC adds the checksum.
- Sends queue and go out one frame at a time, in call order. A refused or failed send does not block the ones behind it.
- A reply over the mode's budget is refused, not cut. A reply that does not end with the callsign is refused.
- The transport refuses to start without a licensed callsign. An empty value, `N0CALL` or a callsign with no digit throws at construction (97.119).
- The HTTP server keys the transmitter only for a loopback client, or for a client that sends `QSOLINK_KISS_TOKEN` as a bearer token. Any other client gets the reply with `"radio": "refused"`.
- Vercel never opens a TCP socket to a TNC.

The tests use fast-check for KISS escaping, the streaming decoder and the AX.25 frame round trip, plus a fake TCP server. It has not been run against a real TNC, Direwolf or a radio, so it is untested on real hardware. A licensed operator should check the first transmission with a dummy load, and confirm it meets the rules for the band and mode. See [docs/kiss-transport.md](docs/kiss-transport.md).

## Model steps

The Kiro agent or the direct agent still answers each line. With `ADAPTION_API_KEY` set and `QSOLINK_ADAPTION=1`, the gateway can also call hosted models at four points. With either one missing, the gateway calls no model and sends the model-free replies. The public site sets both and runs under the caps below.

| Step | Trigger | Model | What it does |
| --- | --- | --- | --- |
| Reply language | `WX:97035 LANG:TL` | `nemotron-SEA-LION-v4.8-120b-a12b` | Translates the finished reply. Codes TL, ID, MS, VI, TH, ES. |
| Squeeze | any answer that would end in `TX CUT` | `glm-5.3-flash` | Rewrites the text to fit the budget, in up to three passes. 12 of 12 live attempts fit on 29 Nov 2026. |
| Free text | a line that matches no template | `glm-5.3-flash` | Offers a template line in the ghost reply. The operator keys it. |
| Claim check | a rewritten `HFAsk` answer | `deepseek-v4-flash` | Names claims the source does not state. A flagged rewrite is replaced by the source's first sentence. |

**Checks in code.** Each output passes a check before it is sent. It must fit the byte budget, end with the callsign signed once, and keep every number of the source. A suggested line must parse with the gateway's own parser. A failed check, a timeout, a rate limit or a network error sends the reply the model-free path would have sent. `QSOLINK_MODEL_DEADLINE_MS` (default 20000) is the longest one request may spend in model steps. Properties 15 to 21 and MS-1 to MS-7 cover this.

**Caps.** A request that reaches a model step takes one unit from three budgets:

| Cap | Variable | Default |
| --- | --- | --- |
| Per visitor IP, per hour | `QSOLINK_ADAPTION_PER_IP_HOUR` | 3 |
| Per server process, per hour | `QSOLINK_ADAPTION_GLOBAL_HOUR` | 30 |
| Per server process, per day | `QSOLINK_ADAPTION_DAILY` | 100 |

When any budget is spent, the gateway sends the model-free reply. The response JSON carries `adaption: "used"` when a model step ran under the cap and `adaption: "capped"` when the cap refused it. The field is absent when no model step was asked for. The counters live in memory. On Vercel each function instance keeps its own, so the caps bound one instance, not the whole site. A spending limit set with the model provider is the only hard cap.

**Squeeze history.** The squeeze step first used `deepseek-v4-flash` and fit at most 2 of 9 attempts. `glm-5.3-flash` with the source's digit runs listed in the prompt fit 12 of 12. Without that list it fit 5 of 12, then 6 of 12. On 12 harder held-out texts with 8 to 15 numbers each, one pass fit 2 of 12, so the 12 of 12 holds for proof-style answers only. `QSOLINK_SQUEEZE_MODEL` swaps the model: unset keeps `glm-5.3-flash`, `gemma` selects the hosted base `gemma-4-31b-it`, and any other value is used as a model id. In a one-pass trial of 9 attempts the base `gemma-4-31b-it` fit 3 in 19 to 60 s, and `glm-5.3-flash` fit 3 in 1 to 2 s. [docs/adaption-runs.md](docs/adaption-runs.md) records the live calls with inputs, outputs, times and failures. See also [docs/model-steps.md](docs/model-steps.md).

## Dictionary

`dict/dictionary.json` is the published compression table: 99 entries, each a token and the plain English phrase it stands for. `src/compress.ts` replaces known phrases, longest first, and outputs uppercase. Anyone can reverse a message with the file.

- Plain substitution only. Nothing is encrypted or keyed.
- Every token is shorter than its phrase, and no token equals a word inside any phrase, so expansion is unambiguous (Properties 8 and 9).
- The dictionary never changes without a commit that also updates `dict/README.md`. A development hook runs the compression tests when either file is saved.

`npm run grow:dict` asks a hosted model for new entries at build time. The model only proposes. Code keeps an entry only if its token is shorter than its phrase, collides with no token or word in the corpus, the phrase has at most 4 words and occurs at least 3 times, and the entry saves bytes. The 18 entries kept on 29 Nov 2026 save 13.6% of the bytes on the proof set's 170 valid lines. Seven proposals were rejected for being longer than 4 words. See [docs/dict-growth.md](docs/dict-growth.md) and [dict/README.md](dict/README.md).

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

## API reference

### POST /api/key

Takes `{ "line": "WX:97035" }` and returns the exchange over the link model.

| Field | Meaning |
| --- | --- |
| `status` | `"ok"` when the exchange ran. A failure carries an HTTP status and an `error` string instead. |
| `up`, `down` | `{ ms, bytes }` for the uplink and the downlink. |
| `reply` | The reply text, or the ghost line. |
| `ghost` | `true` when the reply is a ghost line. |
| `nextLine` | The exact line to key next when `ghost` is true, otherwise `null`. Read from the reply that goes on air. |
| `budget`, `callsign` | The byte budget of the mode and the station callsign. |
| `timeline` | Events with `t` in ms: `tx-start`, `tx-end`, `tx-cut`, `tx-dropped`, `gateway-reply`, `rx-end`, `rx-cut`, `rx-dropped`. |
| `decisions` | One entry per gateway check: `{ "check": "template" \| "budget" \| "part97", "decision": "allow" \| "block", "reason": "...", "bytes"?, "budget"? }`. These are the gateway's own decisions. The Kiro hooks run only inside the Kiro agent, so the direct agent does not run them. |
| `noSource` | Set when a data source had no answer, such as `POS:` on a gateway without an aprs.fi key. |
| `drill` | `true` when `QSOLINK_DRILL` is set. Absent otherwise. |
| `translated` | Present only with a `LANG:` suffix. Says whether the reply was translated. |
| `radio` | Present only when the KISS transport is on: `"sent"`, `"failed"`, `"queued"` (the TNC had not answered within the grace time) or `"refused"` (the client is not loopback and sent no `QSOLINK_KISS_TOKEN` bearer token). The reply is the same in every case. |
| `adaption` | `"used"` when a model step ran under the cap, `"capped"` when the cap refused it. Absent when no model step was asked for. |

The request body is at most 2048 bytes, and the server takes 20 lines a minute per IP (429 past that). The Vercel function in `api/key.mjs` serves this endpoint only.

### GET /api/report

The markdown [after-action report](#after-action-report). Local server only.

### GET /api/export/winlink

The [Winlink export](#winlink-export). Local server only. `?id=` returns one message.

### Access rules for the report and the export

Both hold other people's traffic, so they are for the station's own operator.

- The server binds `127.0.0.1` unless `QSOLINK_HOST` says otherwise.
- With `QSOLINK_EXPORT_TOKEN` set, only a request with `Authorization: Bearer <token>` is served. The token is compared in constant time.
- Without a token, only a direct loopback client is served. The socket must be `127.0.0.1` or `::1`, the `Host` header must be `localhost`, `127.0.0.1` or `[::1]`, and there must be no `X-Forwarded-For` or `Forwarded` header. A reverse proxy or a DNS-rebinding page is refused unless you set a token.
- Admin requests are rate limited. Other methods get 405.
- Vercel never serves either endpoint.

More in [docs/api.md](docs/api.md).

## Configuration

Copy [`.env.example`](.env.example) to `.env`. Nothing in it is committed.

| Variable | Purpose |
| --- | --- |
| `QSOLINK_CALLSIGN` | Station callsign that ends every reply. Default `N0CALL`. Use your own licensed callsign. |
| `QSOLINK_AGENT` | `direct` answers from the data sources with no model. `kiro` runs one headless Kiro turn per line. |
| `KIRO_API_KEY` | Lets `kiro-cli` run without an interactive login, such as in CI. |
| `APRS_FI_KEY` | aprs.fi API key for `POS:`. |
| `PORT` | Web server port. Default 8787. |
| `QSOLINK_HOST` | Address the server binds to. Default `127.0.0.1`. |
| `QSOLINK_MODE` | `hf300` (256 bytes, 300 baud, default), `hf1200` (1024 bytes) or `vara` (4096 bytes). Sets the byte budget and the link model's baud rate. |
| `QSOLINK_DROP_RATE`, `QSOLINK_FADE_RATE` | Link-model losses, 0 to 1. Defaults 0.05 and 0.08. |
| `QSOLINK_SMTP_HOST`, `QSOLINK_SMTP_PORT` | SMTP server for `EMAIL:`, such as MailHog. Port defaults to 1025. Unset host: EMAIL is acknowledged only. |
| `QSOLINK_MAILBOX` | JSON-lines file for `MSG:`, such as `data/mailbox.jsonl`. Each message gets an id (`M1`, `M2`, ...) that is never reused, even after a line is removed: the highest number issued is kept in a sidecar file next to it, `<mailbox>.seq` (for example `data/mailbox.jsonl.seq`), which is git-ignored with `*.seq`. Back it up with the mailbox. Unset: MSG is acknowledged only. The report and the Winlink export read it. |
| `QSOLINK_TRAFFIC` | JSON-lines traffic log that `GET /api/report` reads. Default `data/traffic.jsonl`. |
| `QSOLINK_WX_CACHE` | Optional JSON file that keeps the last good forecast per ZIP across restarts. |
| `QSOLINK_HOOK_LOG` | Optional file. Each hook decision is appended as one JSON line. |
| `QSOLINK_TRANSPORT` | Unset: the link model only. `kiss`: also send each signed reply to a TNC over KISS. Needs a licensed `QSOLINK_CALLSIGN`. |
| `QSOLINK_KISS_HOST`, `QSOLINK_KISS_PORT` | TNC address. Defaults 127.0.0.1 and 8001. |
| `QSOLINK_KISS_TOKEN` | Bearer token that lets a non-loopback client key the transmitter through the HTTP server. |
| `ADAPTION_API_KEY`, `QSOLINK_ADAPTION` | Model steps run only when the key is set and `QSOLINK_ADAPTION=1`. |
| `QSOLINK_ADAPTION_PER_IP_HOUR` | Model-step requests one IP may make per hour. Default 3. |
| `QSOLINK_ADAPTION_GLOBAL_HOUR` | Model-step requests one server process allows per hour. Default 30. |
| `QSOLINK_ADAPTION_DAILY` | Model-step requests one server process allows per 24 hours. Default 100. |
| `QSOLINK_SQUEEZE_MODEL` | Squeeze model. Unset: `glm-5.3-flash`. `gemma`: hosted `gemma-4-31b-it`. Any other value is used as a model id. |
| `QSOLINK_MODEL_DEADLINE_MS` | Longest one request may spend in model steps. Default 20000. |
| `QSOLINK_DRILL` | `1` or `true`: exercise mode. |
| `QSOLINK_EXPORT_TOKEN` | Bearer token for the Winlink export and `GET /api/report`. Unset: only a direct loopback client may use them. |
| `QSOLINK_HOME` | Path to a checkout. The installed power's `mcp.json` uses it to start the servers in `mcp/`. |
| `QSOLINK_BUDGET_BYTES` | Byte budget the Crew net log counts against. Overrides `QSOLINK_MODE` there. |
| `QSOLINK_URL` | Crew poller: gateway address. Default `http://localhost:8787`. |
| `DATA_DIR`, `INBOX_DIR`, `OUTBOX_DIR` | Crew: data folder, inbox and outbox. Defaults `data`, `data/inbox` and `data/outbox` under the app. |
| `QSOLINK_MAX_PER_RUN` | Crew poller: lines handled per run. Default 10. |
| `QSOLINK_POLL_BUDGET_MS` | Crew poller: time budget for one run. Default 160000. |
| `QSOLINK_TIMEOUT_MS` | Crew poller: time allowed for one gateway call. Default 150000. |
| `KIROCREW_PROXY_SECRET` | Crew dashboard: when set, it answers only requests the Crew gateway signed. Set by Crew. |
| `QSOLINK_OUTBOX`, `QSOLINK_REQUEST` | Set by the gateway for one headless Kiro turn. Do not set. |
| `VERCEL` | Set by Vercel. The gateway then ignores the KISS transport and refuses the export. |

Keep real values out of the repo. The Crew app needs no secrets of its own.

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

[Configuration](docs/configuration.md) · [API](docs/api.md) · [Radio room](docs/console.md) · [Model steps](docs/model-steps.md) · [Model runs](docs/adaption-runs.md) · [Dictionary growth](docs/dict-growth.md) · [Drill mode](docs/drill-mode.md) · [Winlink export](docs/winlink-export.md) · [KISS transport](docs/kiss-transport.md) · [Outage replay](docs/outage-replay.md) · [Live runs](docs/live-runs.md) · [Kiro power](docs/kiro-power.md) · [Crew app](crew/README.md) · [Proof results](proof/results.md)

## Credits

Forecasts and alerts from the NOAA National Weather Service. Station positions courtesy of [aprs.fi](https://aprs.fi), read under the aprs.fi API terms: every position reply names aprs.fi as its data source, requests send the User-Agent `qsolink/1.0`, a lookup runs only when an operator keys a `POS:` line, and all calls use https. `HFAsk` answers from Wikipedia (CC BY-SA), linked in each reply. ZIP coordinates from the US Census Bureau Gazetteer. Licence counts from FCC data via ARRL. Cell-site outage figures from the FCC Communications Status Report of 2 October 2024. The IBM Plex Mono font is used under the SIL Open Font Licence (`site/public/OFL-IBMPlexMono.txt`).

## Licence

MIT. See [LICENSE](LICENSE).
