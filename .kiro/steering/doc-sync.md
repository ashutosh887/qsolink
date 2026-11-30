---
inclusion: auto
name: doc-sync
description: Use when a change alters a number, feature, test count, proof result or public claim that is repeated in the README, the site pages, the FAQ, llms.txt, the JSON-LD, the Crew README or the GitHub description.
---

# Keep the public copies in sync

One fact has several homes. When a fact changes, update every home in the same change set.

| Home | Path |
| --- | --- |
| Repository README | `README.md` |
| Crew README | `crew/README.md` |
| Site pages and FAQ | `site/src/pages.ts`, `site/src/pages/` |
| Machine-readable summaries | `site/public/llms.txt`, `site/public/llms-full.txt` |
| Structured data | JSON-LD in `site/index.html` |
| Recorded evidence | `docs/`, including `docs/kiro-power.md`, `docs/drill-mode.md`, `docs/winlink-export.md` and `docs/console.md` |
| Env var names | `.env.example`, `docs/configuration.md` |
| Repository description and topics | GitHub, set by the owner with `gh repo edit` |

Steps:

1. Take the new value from `proof/results.json`, a file in `docs/`, or a test run. Do not type a number from memory.
2. Grep every home for the old value and for sibling numbers that move with it (test count, property count, own-line share, proof share).
3. Check each claim against the code before you write it. A claim with no test or recorded run behind it stays out.
4. Run `npm test` and `npm run build:site`.
5. Report any home you could not update, such as the GitHub metadata.

Rules for the copy itself:

- The "simulated link, nothing transmits on air" note has one home, the info button on `/demo`. When you sync a fact, do not carry the note into the README, the llms files, the JSON-LD, meta descriptions or the footer. The FAQ answer to "Does QSOLink transmit on the air?" and the method line on `/results` are the only other places.
- The README closing section is called `Status`. It says what runs today and what comes next, in plain and confident terms.
- Do not name the model provider in prose. Env var names, `src/adaption.ts` and `docs/adaption-runs.md` may keep it.
- Counts to check together: tests (`npm test`), crew tests (`node --test crew/test/*.test.mjs`), specs (four) and properties per spec (templates 31, `MS-1` to `MS-7`, `KG-1` to `KG-5`, `TR-1` to `TR-6`).
