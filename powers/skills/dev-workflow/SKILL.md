---
name: dev-workflow
description: How to change the QSOLink gateway safely. Use when editing templates, ghost lines, byte budgets, hooks or MCP tools, when running the tests or the proof set, when reading the specs in .kiro/specs, or when adding a modifier such as PRI or FMT to a template.
compatibility: Run from a checkout of the QSOLink repository with Node 22.18 or newer. Tests use node:test and fast-check.
metadata:
  repository: https://github.com/ashutosh887/qsolink
---

# QSOLink development workflow

This skill is for working on the repository. For writing a reply to an operator, use `on-air-rules`.

## The five templates

`WX:<ZIP>`, `POS:<CALLSIGN>`, `EMAIL:<TO>:<SUBJECT>:<BODY>`, `MSG:<CALLSIGN>:<TEXT>`, `HFAsk:<QUESTION>`. The parser and the ghost lines live in `src/templates.ts`. Every failure returns one ghost line that names the exact next line to key. When the slip is mechanical, the KEY is the operator's own line, repaired. Otherwise the KEY is the template's entry in `EXAMPLES`. Do not add a sixth template without the full path: parser, ghost, spec, tests, proof set and README.

## Specs

Specs are in `.kiro/specs/`. Read the matching one before changing its area.

- `qsolink-templates`: requirements, design, tasks and a bugfix spec for the parser, ghost lines, budget and Part 97 checks. It carries the numbered correctness properties that the property tests cover.
- `keep-gateway-answering`: how the gateway keeps answering when a source is down.
- `model-steps`: the optional hosted model steps and their caps.

If a change alters a property, update the spec and the test together.

## Test and proof

- `npm test` runs `node --test --experimental-strip-types test/*.test.ts crew/test/*.test.mjs`. Run it before you finish. Property tests use fast-check.
- `node proof/run.mjs` runs the request set in `proof/` and rewrites `proof/results.json` and `proof/results.md`. Every number in the README, the site and any post comes from `proof/results.json`. Do not type a number from memory.
- Hook scripts in `.kiro/hooks/scripts/` read an event as JSON on stdin and exit 2 to block. `test/hook-scripts.test.ts` runs them for real.

## FCC Part 97

- Every reply ends with the station callsign (97.119(a)). The callsign comes from `QSOLINK_CALLSIGN` and counts toward the budget.
- Refuse business or employer traffic with `ERR:PART97:NO BUSINESS TRAFFIC` (97.113(a)(2)-(3)).
- Do not obscure meaning (97.113(a)(4)). The compression dictionary in `dict/` is legal on air because it is published (97.309(a)(4)). Change it only with a commit.
- Do not present QSOLink as regular traffic that other services could carry (97.113(a)(5)). It is an emergency and internet-down tool.
- The checks are in `src/part97.ts`. See `references` in the `on-air-rules` skill for the section list.

## Byte budget rule

Budgets are a per-mode table in `src/budget.ts`: `hf300` 256, `hf1200` 1024, `vara` 4096. The budget is a QSOLink setting, not a protocol limit. Never write 256 or any other budget as a literal anywhere else. Call `budgetFor(mode)` or read `BUDGETS`. The band mode comes from the environment variable `QSOLINK_MODE`, never from the model. Count bytes, not characters.

## Add a modifier

Modifiers are trailing tokens such as ` PRI:EMERGENCY` and ` FMT:ICS213`, allowed on `MSG` and `EMAIL` only.

1. In `src/templates.ts`, add the allowed values as an exported `as const` list next to `PRECEDENCES` and `FORMATS`, and its type.
2. Add the label to the `MODIFIER` pattern and to `MODIFIER_VALUES`. Add the field to the `Radiogram` type. Keep `MODIFIER_TEMPLATES` limited to the templates that accept it.
3. Give a bad value its own ghost reason, in the style of `BAD PRI`, whose KEY parses.
4. Carry the field through delivery: `src/deliver.ts`, the tool schemas in `mcp/reply.mjs`, and the `PARSED` line printed by `.kiro/hooks/scripts/template.mjs`.
5. Tell the runtime agent in `.kiro/agents/qsolink.json` to pass the field through unchanged.
6. Add tests in `test/`, a property in the spec, and proof requests in `proof/`. Run `npm test` and `node proof/run.mjs`.
7. Update the README, the site FAQ, `site/public/llms.txt` and `llms-full.txt`, and the JSON-LD in `site/index.html` in the same change.
