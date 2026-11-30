# API

## POST /api/key

Takes `{ "line": "WX:97035" }` and returns the simulated exchange: the uplink, the gateway reply, the downlink, a timeline and a `decisions` array.

Each entry of `decisions` is one gateway check:

```json
{ "check": "template" | "budget" | "part97", "decision": "allow" | "block", "reason": "...", "bytes": 0, "budget": 0 }
```

`bytes` and `budget` are optional. These are the gateway's own decisions from `src/gateway.ts`. The Kiro hooks run only inside the Kiro agent, so the direct agent does not run them.

`adaption` is `"used"` when a model step ran under the cap and `"capped"` when the cap refused it. It is absent when no model step was asked for. See [model-steps.md](model-steps.md).

The Vercel demo function (`api/key.mjs`) serves this endpoint only.

## GET /api/report

Returns a markdown after-action report from `src/report.ts`. It counts lines per template, the ghost-line rate, Part 97 refusals and replies that fit the byte budget, and lists the ICS-213 header fields of stored messages. Each line is at most 120 bytes and the last line is `73 DE <callsign>`.

`?limit=` sets how many of the newest traffic rows to read (default 200, at most 1000). The Crew poller writes the traffic log. Missing files give an empty report. The endpoint runs on the local server only.
