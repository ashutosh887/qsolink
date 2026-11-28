# QSOLink proof run

**Agent: STUB. Offline deterministic agent; no model and no network were called.**
**Link: SIMULATED. ThrottledLink in-process; nothing transmitted on air.**

200 messages (30 malformed on purpose), 5 runs (seeds 1, 2, 3, 4, 5), 300 baud, drop 0.05, fade 0.08 each way. Values are mean ± sample SD over runs.

| Metric | Baseline | QSOLink |
|---|---|---|
| Mean bytes per round trip (up + down) | 138.9 ± 4.9 | 196.3 ± 5.0 |
| Mean airtime per round trip at 300 baud (s) | 4.5 ± 0.2 | 6.3 ± 0.1 |
| Valid lines answered, no follow-up | 61.9% ± 2.7% | 66.2% ± 3.0% |
| Malformed lines answered with one usable ghost line | 0.0% ± 0.0% | 74.0% ± 6.4% |
| Replies within 256 bytes | 75.9% ± 1.3% | 100.0% ± 0.0% |
| Replies ending with the callsign | 0.0% ± 0.0% | 100.0% ± 0.0% |
| Largest reply (bytes) | 431.8 ± 0.4 | 256.0 ± 0.0 |

Valid lines answered, by template:

| Template | Baseline | QSOLink |
|---|---|---|
| WX | 74.7% ± 7.1% | 74.7% ± 7.1% |
| POS | 78.8% ± 6.0% | 78.8% ± 6.0% |
| EMAIL | 80.0% ± 5.7% | 80.0% ± 5.7% |
| MSG | 75.9% ± 7.0% | 75.9% ± 7.0% |
| HFAsk | 0.0% ± 0.0% | 21.8% ± 2.6% |

- Baseline: directAgent from src/agents.ts with NOAA and aprs.fi replaced by stub text; no hooks, no compression, no budget fit, no ghost lines.
- QSOLink: handle() from src/gateway.ts with stub WX/POS/EMAIL/MSG text; HFAsk via src/hfask.ts hfaskAgent(staticSearch).
- Drops and fades hit both modes identically per message; a reply that is cut or dropped on the way down counts as not answered.
- Regenerate with `npm run proof:gen` and `npm run proof`.
