# NOAA outage replay

`weatherFor` in `src/weather.ts` keeps the last good forecast for each ZIP. When NOAA fails or times out, it returns that forecast prefixed `CACHED <age>:`, for example `CACHED 3H`. The NOAA call times out after 8 seconds. With nothing cached, the NOAA error propagates.

## Measurement

`node --experimental-strip-types scripts/outage-replay.mjs` runs three passes over the 34 distinct, well-formed WX ZIPs in `proof/messages.jsonl`, and writes `proof/outage-replay.json`.

1. Cold: NOAA unreachable, nothing cached.
2. Warm: NOAA answers, so each ZIP is cached.
3. Outage: three hours later by an injected clock, NOAA unreachable again.

| Pass | Requests | Answered | Marked CACHED | Signed and within 256 bytes |
| --- | --- | --- | --- | --- |
| Cold, NOAA down | 34 | 0 | 0 | 0 |
| Warm, NOAA up | 34 | 34 | 0 | 34 |
| Outage after warm | 34 | 34 | 34 | 34 |

Every outage reply carried the age label `3H`.

## Limits

- The NOAA side is a stand-in that returns the same JSON shapes as api.weather.gov. The run proves the replay path, not live NOAA uptime.
- Only a ZIP that was answered before the outage can be replayed. A ZIP never requested gets the error, as the cold pass shows.
- The cache is read in process or from the file named by `QSOLINK_WX_CACHE`. The 34 of 34 includes both.
