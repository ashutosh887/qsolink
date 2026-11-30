# Model steps

The Kiro agent still answers each line. With `ADAPTION_API_KEY` set and `QSOLINK_ADAPTION=1`, the gateway can also call hosted models at four points. With either one missing, the gateway calls no model and sends the model-free replies. The public site sets both and runs under the caps below.

| Step | Trigger | Model | What it does |
| --- | --- | --- | --- |
| Reply language | `WX:97035 LANG:TL` | `nemotron-SEA-LION-v4.8-120b-a12b` | Translates the finished reply. Codes: TL, ID, MS, VI, TH, ES (`LANGS` in `src/templates.ts`). |
| Squeeze | any answer that would end in `TX CUT` | `glm-5.3-flash` | Rewrites the text to fit the budget, in up to three passes. 12 of 12 live attempts fit on 29 Nov 2026. |
| Free text | a line that matches no template | `glm-5.3-flash` | Offers a template line in the ghost reply. The operator keys it. |
| Claim check | a rewritten `HFAsk` answer | `deepseek-v4-flash` | Names claims the source does not state. A flagged rewrite is replaced by the source's first sentence. |

## Checks in code

Each output passes a check in code before it is sent. It must fit the byte budget, end with the callsign signed once, and keep every number of the source. A suggested line must parse with the same parser the gateway uses. A failed check, a timeout, a rate limit or a network error sends the reply the model-free path would have sent.

## Caps

A request that reaches a model step takes one unit from three budgets:

- `QSOLINK_ADAPTION_PER_IP_HOUR` (default 3) for the visitor's IP.
- `QSOLINK_ADAPTION_GLOBAL_HOUR` (default 30) for the server process.
- `QSOLINK_ADAPTION_DAILY` (default 100) for the server process.

When any budget is spent, the gateway sends the reply the model-free path would have sent. The JSON from `POST /api/key` carries `adaption: "used"` when a model step ran under the cap and `adaption: "capped"` when the cap refused it. The field is absent when no model step was asked for. The console shows "capped, try again later".

The counters live in memory. On Vercel each function instance keeps its own, and a recycled instance starts at zero. The caps bound one instance, not the site. Only a spending limit set with the model provider is a hard cap. Without `ADAPTION_API_KEY` no model step runs and no request is counted.

## Squeeze history

The squeeze step first used `deepseek-v4-flash` and fit at most 2 of 9 attempts. `glm-5.3-flash` with the source's digit runs listed in the prompt fit 12 of 12. Without that list it fit 5 of 12, then 6 of 12. On 12 harder held-out texts with 8 to 15 numbers each, one pass fit 2 of 12, so the 12 of 12 holds for proof-style answers only. [adaption-runs.md](adaption-runs.md) records live calls with inputs, outputs, times and failures.

`QSOLINK_SQUEEZE_MODEL` swaps the squeeze model. In a one-pass trial of 9 attempts, the base `gemma-4-31b-it` fit 3 in 19 to 60 s, and `glm-5.3-flash` fit 3 in 1 to 2 s.

## Gemma adapter (trained, not served, not measured)

A LoRA for the squeeze step on `google/gemma-4-31B-it` has been trained and downloaded. `scripts/gemma-dataset.mjs` builds 10,500 rows from 105,966 generated candidates. Each row passes the same `checkSqueeze` and `checkTranslation` checks the gateway applies, so every kept completion fits its byte limit, keeps every number and ends with the callsign.

The hosted training run finished on 30 Nov 2026: status succeeded, 2 of 2 iterations, platform best win rate 0.6684 (the platform's figure, not a QSOLink measurement). The adapter is rank 8, alpha 8, on `q_proj` and `v_proj`, about 44 MB.

No adapter is in use. The provider does not host trained checkpoints, so serving needs a GPU host, and that is waiting on a quota. Until the adapter is served and measured with `scripts/gemma-compare.mjs`, nothing in the gateway calls it and no result is claimed. [gemma-adapter.md](gemma-adapter.md) records the dataset, the run and its limits.

## Dictionary growth

`npm run grow:dict` asks `deepseek-v4-flash` for new dictionary entries at build time. Code keeps an entry only if its token is shorter than its phrase, collides with no token or word in the corpus, and saves bytes. The 18 kept entries save 13.6% of the bytes on the proof set's 170 valid lines. See [dict-growth.md](dict-growth.md).

## Proof run

The proof run covers these steps with a stub model. It measures what the checks let through and says nothing about model quality. The rules are in `src/adaption.ts`, the templates spec (R6 to R10, Properties 15 to 21) and the model-steps spec (seven properties, numbered 22 to 28 in its own design file).
