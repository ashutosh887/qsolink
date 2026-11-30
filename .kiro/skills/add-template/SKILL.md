---
name: add-template
description: Add a sixth operator template (a new line type such as WX or HFAsk) to the QSOLink gateway without breaking the parser, ghost lines, byte budget, Part 97 checks, spec, tests, proof set or README. Use when asked to add, rename or remove a template, or to change what a template line looks like.
compatibility: Node 22.18 or newer. Run from the repository root. No network needed for the tests.
---

# Add a template to QSOLink

A template is one line an operator keys, such as `WX:97035`. Five exist: WX, POS, EMAIL, MSG, HFAsk. The parser is deterministic code in `src/templates.ts`. The model never decides whether a line is valid. Work through the steps in order and run the check at the end of each one.

Use `NEWT` below for the new template name, `newt` for its lower-case form.

## 1. Write the requirement first

Edit `.kiro/specs/qsolink-templates/requirements.md`. Add a numbered item under R1 in the form `WHEN a line matches NEWT:<FIELD>, THE gateway SHALL parse it as a NEWT request.` Add one bad-line example to R2 if the ghost reason is new. Add a task to `tasks.md`.

## 2. Parser and ghost lines (`src/templates.ts`)

1. Add `"NEWT"` to the `Template` union.
2. Add a `Parsed` variant with the parsed fields.
3. Add one valid line to `EXAMPLES`. A failed line that cannot be repaired returns this example as its `KEY:`, so it must parse.
4. Add `"NEWT"` to `NAMES`.
5. Add a `case "NEWT"` to `parseStrict`. Return `ghost("<REASON>", "NEWT")` for each content fault. Use short upper-case reasons such as `BAD ZIP` or `MISSING FIELD`. Never throw.
6. Do not edit `repairs`. It already handles case, a space for the first colon and words before the template name for every name in `NAMES`. A repaired line is dropped if it is over `MAX_REPAIR_BYTES` (160) or does not parse.

Check: `node --test --experimental-strip-types test/templates.test.ts`. Properties P1 to P4 must still pass.

## 3. Agents

1. `src/agents.ts`: add a `case "NEWT"` to `directAgent`. The `switch` over `req.template` has no default, and there is no type checker in the repo, so a missing case returns `undefined` and the gateway sends `ERR:NO SOURCE`. Test the new line through `directAgent` to catch this.
2. If the template needs a data source, put the lookup in its own module under `src/` and add a stdio tool under `mcp/` (see `mcp/noaa.mjs` for the shape). Declare the server only in `.kiro/agents/qsolink.json` add `@server` to `tools`, and add `<server>/*` to the `mcp` allow rule in `permissions.rules`. Do not create `.kiro/settings/mcp.json`: that would load the product tools in development chats.
3. Add the new template to the sentence in the agent `prompt` that says which tool each template uses. Do the same in `.kiro/agents/qsolink-redteam.json`, and add the `--trust-tools` entry if there is a new server (also in `src/agents.ts` and `.github/workflows/ci.yml`).

## 4. Byte budget

Do not write a number such as 256 anywhere. The budget comes from `BUDGETS` in `src/budget.ts`. `handle` in `src/gateway.ts` already fits every reply with `finalize`. If the new reply needs a long source, shorten it with the published dictionary (step 6) and check that the reply with its callsign is within `budgetFor("hf300")`.

Check: `node --test --experimental-strip-types test/budget.test.ts test/gateway.test.ts`. Properties P5 to P7 and P11 to P14 must still pass.

## 5. Part 97

1. The reply must end with the station callsign. `finalize` does this and `checkReply` in `src/part97.ts` verifies it. Do not sign inside the agent code.
2. Request fields are checked by `isBusiness` in `handle`. If the new template carries free text, make sure that text is part of the parsed object so the business check sees it. If it is delivered through an MCP tool, call `refuse(...)` on the free-text fields in `mcp/reply.mjs` as `send_email` does.
3. The template is not for regular traffic that other radio services could carry (97.113(a)(5)). If it is, do not add it. Say so in the requirement.
4. Do not add encoding that hides meaning (97.113(a)(4)).

Check: `node --test --experimental-strip-types test/hooks.test.ts`.

## 6. Dictionary, only if the reply uses new abbreviations

Add each token to `dict/dictionary.json` and describe it in `dict/README.md`. The file is the public definition that makes on-air compression legal (97.309(a)(4)). Every token must be shorter than the phrase it replaces. Change nothing else in that file.

Check: `node --test --experimental-strip-types test/compress.test.ts`. The round-trip properties P8 to P10 must pass.

## 7. Tests

1. `test/templates.test.ts`: add the valid line to the `request` arbitrary so P3 covers it, and add one malformed line to the list in "malformed lines yield one ghost line". Add your slips to P4 only if they are new kinds.
2. `test/gateway.test.ts`: add a valid line to the `fc.constantFrom` list near line 17 so P14 (one signed line within budget) covers the new template.
3. `proof/generate.mjs`: add `"NEWT"` to `TEMPLATES`, a valid-line generator and six corruptions. Run `npm run proof:gen`, then `npm run proof`. Update the stub agent in `proof/run.mjs`. `test/proof.test.ts` expects 200 lines, 40 per template and 6 malformed per template; update the counts and the template list there.
4. Do not change a property to make it pass. A failing property is a bug in the parser or the reply path.

## 8. Public text

Update the template table and the "five templates" wording in `README.md`, the `Template` examples in `.kiro/steering/product.md`, the design property text that says "five templates" in `.kiro/specs/qsolink-templates/design.md`, `site/src/lib/console.ts`, and the table on the page. Take any number from `proof/results.json`, never from memory. Keep `package.json` and the GitHub description in line with the README.

## 9. Final check

Run `npm test` and `npm run proof`. Then run one headless line through the real agent and read the hook log:

```
QSOLINK_HOOK_LOG=/tmp/hooks.jsonl kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "NEWT:<example>"
```

The log must show `template parsed`, `budget allow` and `part97 allow`.
