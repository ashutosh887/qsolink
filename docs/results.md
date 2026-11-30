# Results

The full proof-run results. The README shows the main table. Back to the [README](../README.md).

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

The stub model makes 308 calls in this run. About 20% of its rewrites are sloppy and 10% of its claim checks flag a claim. These counts show what the code checks let through, not how good a real model is. Regenerate with `npm run proof:gen` and `npm run proof`. Per-template detail is in [proof/results.md](../proof/results.md) and on the [results page](https://qsolink.vercel.app/results).
