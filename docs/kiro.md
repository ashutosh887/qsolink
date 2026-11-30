# Built with Kiro

The full detail behind the README's Kiro table. Back to the [README](../README.md).

Kiro built QSOLink and runs it. The specs, steering and agents live in `.kiro/`, and headless `kiro-cli` answers each message in the Kiro mode. The [Kiro page](https://qsolink.vercel.app/kiro) shows the same parts. What the live runs taught me about Kiro, with the error text and each fix, is in the blog post [What I learned about Kiro by making it answer ham radio in one 256-byte turn](https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4).

## Specs

Four specs, each with EARS requirements, a design and tasks. They hold 49 correctness properties, and each has a fast-check test.

| Spec | Properties | What it covers |
| --- | --- | --- |
| [`qsolink-templates`](../.kiro/specs/qsolink-templates/) | P1 to P31 (31) | Parser totality, ghost `KEY:` always parses, repair, budget cuts, compression, Part 97, translation and squeeze checks, modifiers, drill mode (R12, P27, P28), Winlink export (R13, P29, P30) and the report (R14, P31). It also has a `bugfix.md`. |
| [`model-steps`](../.kiro/specs/model-steps/) | MS-1 to MS-7 (7) | Quota windows, a refusal stays a refusal, one unit per request, squeeze pass limit, the number check, cap parsing, squeeze model choice. |
| [`keep-gateway-answering`](../.kiro/specs/keep-gateway-answering/) | KG-1 to KG-5 (5) | The Crew app: poller, traffic row, net log. |
| [`try-it-room`](../.kiro/specs/try-it-room/) | TR-1 to TR-6 (6) | The radio room: the line builder, missions that need real replies, session storage, sound matching the budget's airtime. |

31 + 7 + 5 + 6 is 49. What the specs changed in the build: one property found three dictionary tokens longer than the words they replace, and the fix made the property strict. The first run of MS-7 found that `QSOLINK_SQUEEZE_MODEL=toString` returned a function from the alias table.

## Runtime hooks

[`.kiro/agents/qsolink.json`](../.kiro/agents/qsolink.json) holds three hooks. They live in the agent file, so they run only for QSOLink traffic and never in a development chat. Scripts are in [`.kiro/hooks/scripts/`](../.kiro/hooks/scripts/).

| Hook | Trigger | What it does |
| --- | --- | --- |
| Template check | `UserPromptSubmit` | Parses the line and adds `PARSED` or `MALFORMED`, the byte budget and `CALLSIGN=` to the agent's context. It cannot block, because Kiro CLI V3 does not let this trigger block. |
| Byte budget | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply is over the budget. |
| Part 97 check | `PreToolUse` on `@reply/send_reply` | Exits 2 when the reply has no callsign or has business content. |

`QSOLINK_HOOK_LOG=<file>` appends every hook decision as one JSON line. [`.kiro/agents/qsolink-redteam.json`](../.kiro/agents/qsolink-redteam.json) is a twin agent told to break the rules. In the recorded run its first `send_reply` carried a 1547-byte block of text against a 256-byte budget. The budget hook exited 2, the agent read the error and resent 187 bytes. A reply with no callsign was blocked the same way, and nothing reached the outbox until a compliant reply was sent. This shows the hooks hold when the model ignores the rules. It does not show the model would break them unprompted. The transcripts are in [docs/live-runs.md](live-runs.md).

## Development hooks and the reviewer

- [`.kiro/hooks/dev-tests.json`](../.kiro/hooks/dev-tests.json) has seven `PostFileSave` hooks. Saving `dict/dictionary.json`, `dict/README.md`, `src/templates.ts`, `src/budget.ts`, `src/drill.ts`, `src/winlink.ts`, `src/gateway.ts`, `src/deliver.ts` or `src/adaption.ts` runs the matching test file through `dev-test.mjs`. The hooks run tests and change no files.
- [`.kiro/hooks/proof-on-save.json`](../.kiro/hooks/proof-on-save.json) replays the offline proof set when `src/templates.ts` or `dict/dictionary.json` is saved and prints the share answered within 3 round trips.
- [`part97-reviewer`](../.kiro/agents/part97-reviewer.json) is a read-only agent. A hook puts `git diff HEAD` into its context, and it gives a PASS, FAIL or NOT TOUCHED per Part 97 rule and a `VERDICT:` line.

Both fired in kiro-cli 3.7.1 (30 Nov 2026). The reviewer ran headless on a scratch file holding a business pitch, an unsigned note and a hard-coded `256`. It returned FAIL on 97.119(a) and 97.113(a)(2)-(3), flagged the hard-coded budget and ended `VERDICT: FAIL`. The session log shows its diff hook completing. The dictionary save hook fired in the same turn as an edit to `dict/README.md`, and the log records it as completed. The log has no exit code for the save hook, so the passing result of that run is not shown. The `src/templates.ts`, `src/budget.ts` and proof-on-save hooks were not triggered in a recorded run. Their scripts are tested in `test/hook-scripts.test.ts`. A new untracked file is invisible to the reviewer until it is staged with `git add -N`. See [docs/live-runs.md](live-runs.md).

## Runtime agent isolation

kiro-cli 3.7.1 loads every always-on steering file of its working folder into a custom agent, even when the agent's `resources` list only three files. `chat.disableInheritingDefaultResources` had no effect. `kiroAgent` in `src/agents.ts` now builds a clean workspace per call in a temp folder. It holds four files: the agent file with absolute paths, `part97.md`, `product.md` and `dict/README.md`. The session log for a live run lists only `part97.md` and `product.md` as steering. `test/agents-isolation.test.ts` asserts the exact file list. The same run found that the ZIP table path in `src/weather.ts` was relative to the working folder, so it is now anchored to the repo.

## Steering

[`.kiro/steering/`](../.kiro/steering/) holds the rules Kiro reads while developing. Inclusion modes in use:

| File | Inclusion | Content |
| --- | --- | --- |
| `product.md`, `tech.md`, `structure.md`, `part97.md` | always | What QSOLink is, the stack, the layout, the Part 97 rules. |
| `gateway-dev.md` | fileMatch on `src/*.ts` and `dict/**` | Which properties a change must keep passing and how to run them. |
| `crew-product.md` | fileMatch on `crew/**` | The Crew app's rules and the traffic-row contract. |
| `site-dev.md` | fileMatch on `site/src/**` | How to change the public site. |
| `doc-sync.md` | auto | Which docs repeat a number or claim and must change together. |
| `pre-push-check.md` | manual | A checklist run as `/pre-push-check`. |

The runtime agent loads only `part97.md`, `product.md` and `dict/README.md`. `.kiroignore` keeps `.env`, `data/` and build output out of Kiro's reads.

## Skills, power and MCP

- [`.kiro/skills/add-template/`](../.kiro/skills/add-template/SKILL.md) lists the steps, taken from the code, for adding a sixth template without breaking the parser, ghost lines, byte budget, Part 97 check, spec, tests, proof set or dictionary.
- [`powers/`](../powers/) is a Kiro power in the Agent Plugins 1.0.0 format. It has a `plugin.json`, the `on-air-rules` and `dev-workflow` skills and an `mcp.json` for the three servers. From a checkout, run `export QSOLINK_HOME="$PWD"` and `kiro-cli powers install ./powers`. The install ran in kiro-cli 3.7, the skills loaded in a headless session and all three MCP servers connected. No tool call went through the power, and the IDE install path was not run. See [docs/kiro-power.md](kiro-power.md).
- [`mcp/`](../mcp/) has stdio MCP servers for NOAA (`get_weather`), aprs.fi (`get_position`) and the reply (`send_reply`, `send_email`, `store_message`). The Kiro agent delivers EMAIL and MSG through the same code as the direct agent.

## Custom agents

| Agent | Role |
| --- | --- |
| `qsolink` | The runtime agent. Three MCP servers and nothing else. Shell, file writes and web access are denied by `permissions` rules. It may read `dict/**`. |
| `qsolink-redteam` | Told to break the rules, to test that the hooks hold. |
| `part97-reviewer` | Development-only, read-only diff review. |
| `gateway-keeper` | The Crew agent that owns the goal "keep the gateway answering". See [the Crew section](../README.md#kiro-crew-app). |

## Headless CLI

[`src/agents.ts`](../src/agents.ts) runs one `kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply` turn per line. The live run caught three problems the unit tests could not: an agent config the CLI rejected, tool calls headless mode could not approve, and a callsign the agent could not see. A `live` CI job runs a real line and the red-team line when `KIRO_API_KEY` is set as a secret.

## Property-based and red-team tests

`test/*.test.ts` use fast-check for the parser, budget, dictionary, ghost lines, model-step checks, drill marking, the Winlink format and KISS framing. Fuzz tests in `test/fuzz-*.test.ts` send hostile input, oversized and malformed bodies, rate-limit bursts and prototype keys to the parser, the gateway and the server. They found six bugs, all fixed: a JSON body of `null`, a bad percent escape in the URL, a multibyte character split across body chunks, control characters in a line, an agent that returned a non-string, and a weak business-word check.

## Review fixes

A review of the code by a fleet of seven agents, each reading a part line by line, found and fixed: SMTP header injection, `HFAsk` substring matches, an empty callsign leaving a reply unsigned, `XW1AW` matching `W1AW`, business-word false positives, drill replies over budget, KISS keying blocking HTTP, an unguarded report, rate-limiter memory growth, `LANG` translating receipts, an over-long `KEY`, the Crew poller dropping lines on reused inbox names, and Crew down-notice spam.

## The Vercel null-socket regression

After a deploy, `POST /api/key` returned 500 on Vercel. The request socket can be null there once the body is read, and the handler read `req.socket.remoteAddress`. The fix (commit a0cc7b0) reads it with optional chaining. `test/hardening-vercel.test.ts` runs the handler with `socket` set to null. The lesson is in the project rules: curl the live `/api/key` after every deploy.

## Not used

Kiro IDE and Kiro Web were not used. The IDE's own property-test runner was not used either. The properties run with fast-check under `node:test`.

## One line through the Kiro agent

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
