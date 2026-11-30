# Proof run

200 requests (30 malformed on purpose), 5 runs (seeds 1, 2, 3, 4, 5), 300 baud, 5.0% of transmissions lost, fades 0.000325 per byte. Values are the mean ± sample standard deviation over the runs.

| Metric | Baseline | QSOLink |
|---|---|---|
| Requests answered within 3 round trips | 67.6% ± 0.4% | 98.8% ± 0.6% |
| Well-formed requests answered | 79.5% ± 0.5% | 99.5% ± 0.3% |
| Malformed requests answered | 0.0% ± 0.0% | 94.7% ± 3.0% |
| Round trips per answered request | 1.2 ± 0.0 | 1.3 ± 0.0 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.4 ± 0.2 |
| Bytes on air per request | 201.1 ± 4.7 | 288.8 ± 3.4 |
| Replies within 256 bytes | 72.3% ± 0.9% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Largest reply (bytes) | 432.0 ± 0.0 | 256.0 ± 0.0 |

Requests answered, by template:

| Template | Baseline | QSOLink |
|---|---|---|
| WX | 84.0% ± 1.4% | 98.5% ± 3.4% |
| POS | 84.5% ± 1.1% | 98.5% ± 1.4% |
| EMAIL | 85.0% ± 0.0% | 99.0% ± 1.4% |
| MSG | 84.5% ± 1.1% | 99.0% ± 1.4% |
| HFAsk | 0.0% ± 0.0% | 99.0% ± 1.4% |

Ghost lines, measured at the gateway with no link: for 30 malformed lines, 100.0% of first replies name a line that parses, and 46.7% name the operator's own line repaired.

Adaption steps, measured at the gateway with no link (a stub model; see the label below):

| Step | Result |
|---|---|
| LANG:TL on WX and POS lines | 54 of 68 replies translated, 14 stayed English after a failed check; every reply within budget: 68 of 68, signed: 68 of 68, every number of the English reply kept: 68 of 68 |
| Squeeze instead of cut | 68 of 170 replies are cut today; 23 of them fit after a rewrite (every number kept in 23, 229 bytes shorter on average), 45 still cut |
| Free text to a template line | 0 of 30 malformed lines are free text; 0 got a suggested line, 0 of them parse, 0 are the operator's intended line |
| Claim check on rewritten HFAsk answers | 30 rewrites checked, 5 flagged and replaced by the source's first sentence, 25 used |

Model calls in this run: 308. Stub. An offline deterministic model behind a stub fetch stands in for the hosted model API; no network is called. About 20% of its rewrites are sloppy (a number dropped, over the limit, or no callsign) and 10% of its claim checks flag a claim. These counts show what the code checks pass, not how good a real model is.

- Agent: Stub. An offline deterministic agent stands in for the model turn; no model and no network are called.
- Link: Simulated. ThrottledLink runs in process; nothing is transmitted on air.
- Baseline: The raw source text for each request (directAgent with NOAA and aprs.fi replaced by stub text). No model, so HFAsk gets no answer. No budget fit, no callsign, no ghost lines.
- QSOLink: handle() from src/gateway.ts with stub WX, POS, EMAIL and MSG text and hfaskAgent() over a stub search answer.
- Operator: Up to 3 round trips per request. After silence or a cut reply the operator keys the same line again. After a ghost line the operator keys the line it names, or the corrected line when it names the template example.

Regenerate with `npm run proof:gen` and `npm run proof`.
