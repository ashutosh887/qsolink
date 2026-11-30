---
inclusion: fileMatch
fileMatchPattern: ["src/templates.ts", "src/budget.ts", "src/part97.ts", "src/agents.ts", "src/gateway.ts", "src/deliver.ts", "src/drill.ts", "src/winlink.ts", "src/report.ts", "src/adaption.ts", "src/hfask.ts", "dict/**"]
---

# Gateway code: how to change it

The parser, the byte budgets and the Part 97 check are deterministic code. The model never decides whether a line is valid, how long a reply may be, or whether a reply is legal.

- Spec: `.kiro/specs/qsolink-templates/`. Properties 1 to 31 in `design.md` are the contract. A change to `src/templates.ts` keeps Properties 1 to 4 and 22 to 26 passing. A change to `src/budget.ts` keeps Properties 5 to 7 and 14 passing. `src/drill.ts` keeps 27 and 28, `src/winlink.ts` keeps 29 and 30, `src/report.ts` keeps 31, and `src/adaption.ts` keeps 15 to 21 and MS-1 to MS-7 (`model-steps` spec).
- Byte budgets live only in `src/budget.ts`, one table per mode. Do not write 256 anywhere else. Count bytes, not characters, and never cut inside a UTF-8 sequence.
- Every failure is a ghost line, `ERR:<REASON> KEY:<line that parses>`. The KEY must parse; Property 2 checks it.
- `dict/dictionary.json` is the published compression table (47 CFR 97.309(a)(4)). Change it only with a commit that also updates `dict/README.md`. Every entry must shorten text (Property 8).
- Adding or renaming a template is a larger change. Use the `add-template` skill in `.kiro/skills/`.
- Tests: `node --test --experimental-strip-types test/<module>.test.ts`. The dev hooks in `.kiro/hooks/dev-tests.json` run the matching file when you save `src/templates.ts`, `src/budget.ts`, `src/drill.ts`, `src/winlink.ts`, `src/gateway.ts`, `src/deliver.ts`, `src/adaption.ts` or `dict/`. Run `npm test` before you stop.
- No new runtime dependencies. Comments only for reasons that are not obvious.
