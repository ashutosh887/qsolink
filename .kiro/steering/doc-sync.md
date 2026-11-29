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
| Recorded evidence | `docs/` |
| Repository description and topics | GitHub, set by the owner with `gh repo edit` |

Steps:

1. Take the new value from `proof/results.json`, a file in `docs/`, or a test run. Do not type a number from memory.
2. Grep every home for the old value and for sibling numbers that move with it (test count, property count, own-line share, proof share).
3. Check each claim against the code before you write it. A claim with no test or recorded run behind it stays out.
4. Run `npm test` and `npm run build:site`.
5. Report any home you could not update, such as the GitHub metadata.
