# API

## POST /api/key

Takes `{ "line": "WX:97035" }` and returns the exchange over the 300-baud link model: the uplink, the gateway reply, the downlink, a timeline and a `decisions` array.

Each entry of `decisions` is one gateway check:

```json
{ "check": "template" | "budget" | "part97", "decision": "allow" | "block", "reason": "...", "bytes": 0, "budget": 0 }
```

`bytes` and `budget` are optional. These are the gateway's own decisions from `src/gateway.ts`. The Kiro hooks run only inside the Kiro agent, so the direct agent does not run them.

`adaption` is `"used"` when a model step ran under the cap and `"capped"` when the cap refused it. It is absent when no model step was asked for. See [model-steps.md](model-steps.md).

`drill` is `true` when `QSOLINK_DRILL` is set. See [drill-mode.md](drill-mode.md).

`radio` appears only when the KISS transport is on. It is `"sent"`, `"failed"`, `"queued"` (the TNC had not answered within the grace time) or `"refused"` (the client is not loopback and sent no `QSOLINK_KISS_TOKEN` bearer token). The reply is the same in every case. See [kiss-transport.md](kiss-transport.md).

`noSource` is set when a data source had no answer, such as `POS:` on a gateway without an aprs.fi key. The public demo has a key, so its `POS:` lookups answer.

The Vercel demo function (`api/key.mjs`) serves this endpoint only.

## GET /api/report

Returns a markdown after-action report from `src/report.ts`. It counts lines per template, the ghost-line rate, Part 97 refusals and replies that fit the byte budget, and lists the ICS-213 header fields of stored messages. Each line is at most 120 bytes and the last line is `73 DE <callsign>`.

`?limit=` sets how many of the newest traffic rows to read (default 200, at most 1000). The Crew poller writes the traffic log. Missing files give an empty report. The endpoint runs on the local server only. Like the export below, it answers a direct loopback client, or a client that sends `Authorization: Bearer <QSOLINK_EXPORT_TOKEN>` when that variable is set. It is never served on Vercel.

## GET /api/export/winlink

Returns stored MSG messages as Winlink B2F text from `src/winlink.ts`. `?id=` returns one message and gives 404 when none matches. It gives 404 when `QSOLINK_MAILBOX` is unset. With `QSOLINK_EXPORT_TOKEN` set it needs `Authorization: Bearer <token>`. Without a token, only a direct loopback client is served: a request with a forwarding header or a non-loopback `Host` is refused. Vercel never serves it. See [winlink-export.md](winlink-export.md).

The server binds `127.0.0.1` unless `QSOLINK_HOST` is set. The report and the export both hold other people's traffic.
