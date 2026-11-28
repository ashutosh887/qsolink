# Proof run

200 requests (30 malformed on purpose), 5 runs (seeds 1, 2, 3, 4, 5), 300 baud, 5.0% of transmissions lost, fades 0.000325 per byte. Values are the mean ± sample standard deviation over the runs.

| Metric | Baseline | QSOLink |
|---|---|---|
| Requests answered within 3 round trips | 67.6% ± 0.4% | 98.8% ± 0.6% |
| Well-formed requests answered | 79.5% ± 0.5% | 99.5% ± 0.3% |
| Malformed requests answered | 0.0% ± 0.0% | 94.7% ± 3.0% |
| Round trips per answered request | 1.2 ± 0.0 | 1.3 ± 0.0 |
| Airtime per request (s) | 6.4 ± 0.1 | 9.3 ± 0.2 |
| Bytes on air per request | 201.1 ± 4.7 | 288.1 ± 3.4 |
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

Ghost lines, measured at the gateway with no link: for 30 malformed lines, 100.0% of first replies name a line that parses, and 33.3% name the operator's own line repaired.

- Agent: Stub. An offline deterministic agent stands in for the model turn; no model and no network are called.
- Link: Simulated. ThrottledLink runs in process; nothing is transmitted on air.
- Baseline: The raw source text for each request (directAgent with NOAA and aprs.fi replaced by stub text). No model, so HFAsk gets no answer. No budget fit, no callsign, no ghost lines.
- QSOLink: handle() from src/gateway.ts with stub WX, POS, EMAIL and MSG text and hfaskAgent() over a stub search answer.
- Operator: Up to 3 round trips per request. After silence or a cut reply the operator keys the same line again. After a ghost line the operator keys the line it names, or the corrected line when it names the template example.

Regenerate with `npm run proof:gen` and `npm run proof`.
