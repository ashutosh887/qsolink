---
inclusion: manual
---

# Pre-push check

Run this as `/pre-push-check` (or pull it in with `#pre-push-check`) before you hand work back.

1. `npm test` passes in full (gateway tests and `crew/test`).
2. `node --experimental-strip-types proof/run.mjs` runs and the shares in `proof/results.json` still match what the README and site say.
3. Every JSON file under `.kiro/` and `powers/` parses.
4. `.kiro/` is not listed in `.gitignore`, and `git ls-files .kiro` lists the agents, hooks, specs, steering and skills.
5. `git ls-files` shows no `.env`, `data/`, `outbox.jsonl`, key, local path, account name or private planning file.
6. The runtime agent `.kiro/agents/qsolink.json` lists only `part97.md`, `product.md` and `dict/README.md` in `resources`.
7. Say what you checked and what you could not check.
