# API

Back to the [README](../README.md).

## POST /api/key

Takes `{ "line": "WX:97035" }` and returns the exchange over the link model.

| Field | Meaning |
| --- | --- |
| `status` | `"ok"` when the exchange ran. A failure carries an HTTP status and an `error` string instead. |
| `up`, `down` | `{ ms, bytes }` for the uplink and the downlink. |
| `reply` | The reply text, or the ghost line. |
| `ghost` | `true` when the reply is a ghost line. |
| `nextLine` | The exact line to key next when `ghost` is true, otherwise `null`. Read from the reply that goes on air. |
| `budget`, `callsign` | The byte budget of the mode and the station callsign. |
| `timeline` | Events with `t` in ms: `tx-start`, `tx-end`, `tx-cut`, `tx-dropped`, `gateway-reply`, `rx-end`, `rx-cut`, `rx-dropped`. |
| `decisions` | One entry per gateway check: `{ "check": "template" \| "budget" \| "part97", "decision": "allow" \| "block", "reason": "...", "bytes"?, "budget"? }`. These are the gateway's own decisions. The Kiro hooks run only inside the Kiro agent, so the direct agent does not run them. |
| `noSource` | Set when a data source had no answer, such as `POS:` on a gateway without an aprs.fi key. The public demo has a key, so its `POS:` lookups answer. |
| `drill` | `true` when `QSOLINK_DRILL` is set. Absent otherwise. See [drill-mode.md](drill-mode.md). |
| `translated` | Present only with a `LANG:` suffix. Says whether the reply was translated. |
| `radio` | Present only when the KISS transport is on: `"sent"`, `"failed"`, `"queued"` (the TNC had not answered within the grace time) or `"refused"` (the client is not loopback and sent no `QSOLINK_KISS_TOKEN` bearer token). The reply is the same in every case. See [kiss-transport.md](kiss-transport.md). |
| `adaption` | `"used"` when a model step ran under the cap, `"capped"` when the cap refused it. Absent when no model step was asked for. See [model-steps.md](model-steps.md). |

The request body is at most 2048 bytes, and the server takes 20 lines a minute per IP (429 past that). The Vercel function in `api/key.mjs` serves this endpoint only.

One entry of `decisions`:

```json
{ "check": "template", "decision": "allow", "reason": "...", "bytes": 0, "budget": 0 }
```

`bytes` and `budget` are optional. The decisions come from `src/gateway.ts`.

## GET /api/report

`GET /api/report` returns a markdown report from `src/report.ts`. It counts lines per template, the ghost-line rate, Part 97 refusals and replies that fit the byte budget, and lists the ICS-213 header fields of stored messages. Each line is at most 120 bytes and the last line is `73 DE <callsign>`.

`?limit=` sets how many of the newest traffic rows to read. The default is 200 and the maximum is 1000. The report reads the traffic log at `QSOLINK_TRAFFIC` (default `data/traffic.jsonl`), which the Crew poller writes, and the mailbox. Missing files give an empty report. Property 31 checks that a report never breaks its limits.

The endpoint runs on the local server only. Like the export below, it answers a direct loopback client, or a client that sends `Authorization: Bearer <QSOLINK_EXPORT_TOKEN>` when that variable is set. It is never served on Vercel.

## GET /api/export/winlink

Returns stored MSG messages as Winlink B2F text from `src/winlink.ts`. `?id=` returns one message and gives 404 when none matches. It gives 404 when `QSOLINK_MAILBOX` is unset. See [winlink-export.md](winlink-export.md).

## Access rules for the report and the export

Both hold other people's traffic, so they are for the station's own operator.

- The server binds `127.0.0.1` unless `QSOLINK_HOST` says otherwise.
- With `QSOLINK_EXPORT_TOKEN` set, only a request with `Authorization: Bearer <token>` is served. The token is compared in constant time.
- Without a token, only a direct loopback client is served. The socket must be `127.0.0.1` or `::1`, the `Host` header must be `localhost`, `127.0.0.1` or `[::1]`, and there must be no `X-Forwarded-For` or `Forwarded` header. A reverse proxy or a DNS-rebinding page is refused unless you set a token.
- Admin requests are rate limited. Other methods get 405.
- Vercel never serves either endpoint.
