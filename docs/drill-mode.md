# Drill mode

Drill mode is for emergency exercises such as ARES and RACES drills. With `QSOLINK_DRILL=1`, every reply carries the word `EXERCISE`, and every stored or sent message is marked as exercise traffic. Drill mode is off by default. With the variable unset, nothing changes. The code is in `src/drill.ts` and the tests are in `test/drill.test.ts`.

## Why a station setting and not a keyed flag

The station that runs the exercise decides whether it is a drill. There is no `DRILL` modifier that an operator keys. Two reasons:

- A drill flag on air could be lost on a fade or left off by mistake. Real traffic would then look like an exercise, or an exercise would look real. With one station setting, every reply from that gateway during the drill carries the word.
- Exercise traffic is marked in plain words that anyone can read. That is the usual ARES/RACES wording, and it adds no encoding (47 CFR 97.113(a)(4)).

## What changes

The replies in this table are real output of `markReply` in `src/drill.ts`.

| Where | Normal | Drill |
| --- | --- | --- |
| Answer | `Today: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL` | `Today: Light Rain, 49F, wind 3 mph NE ALERTS: none EXERCISE N0CALL` |
| Ghost line | `ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT N0CALL` | `ERR:SEPARATOR EXERCISE KEY:MSG:N4HUR:BRIDGE OUT N0CALL` |
| Part 97 refusal | `ERR:PART97:NO BUSINESS TRAFFIC N0CALL` | `ERR:PART97:NO BUSINESS TRAFFIC EXERCISE N0CALL` |
| MSG receipt | `STORED MSG M1 FOR W1AW ICS213 NR1 EMERGENCY N0CALL` | `STORED MSG M1 FOR W1AW ICS213 NR1 EMERGENCY EXERCISE N0CALL` |
| Stored MSG text | `... MSG:BRIDGE OUT` | `... MSG:EXERCISE EXERCISE EXERCISE BRIDGE OUT` |
| EMAIL | subject `ALL SAFE`, body `AT SHELTER B` | subject `EXERCISE ALL SAFE`, body `EXERCISE EXERCISE EXERCISE AT SHELTER B` |
| Winlink export subject | `QSOLINK MSG M1` | `EXERCISE - QSOLINK MSG M1` |
| `POST /api/key` JSON | no `drill` field | `"drill": true` |

## Where the word goes

On a ghost line the word goes in front of ` KEY:`. Everywhere else it goes in front of the callsign. It never goes at the start. Every reader of a reply relies on two things: a ghost line starts with `ERR:`, and the text between ` KEY:` and the callsign is the exact line to key. Those readers are the operator, the demo console (Tab and the link-failure check), the Crew traffic log and net log, and `GET /api/report`. A prefix would hide `ERR:`, and a word after `KEY:` would end up in the line the operator keys. With this placement, `nextLine` in the JSON is read from the reply that goes on air and matches it.

The net log counts a drill ghost line under its own reason, for example `SEPARATOR EXERCISE`, so drill failures show apart from real ones.

## Budget and callsign

` EXERCISE` costs 9 bytes. The marked reply always fits `budgetFor(mode)` and ends with the callsign once:

- If an answer has no room left, its text is cut with `…TX CUT` to make room.
- If a ghost line has no room left, the reason is cut and the line after `KEY:` is kept whole. Only a line to key too long for even that is cut, and the gateway already clips those to 120 bytes.

The budget and Part 97 entries in the `decisions` array are worked out again on the marked reply, so the Checks list shows the bytes that go on air. The word is never added twice.

## Properties

Properties 27 and 28 of the templates spec cover drill mode.

The fast-check properties in `test/drill.test.ts` run for any input text, any callsign and every mode in `BUDGETS`:

- The reply carries `EXERCISE` as a word.
- The reply is within `budgetFor(mode)`.
- The reply ends with ` <callsign>`.
- `markReply` never throws, including on binary strings up to 6000 characters.
- Marking a marked reply changes nothing.
- A ghost line still starts with `ERR:`, and the line after `KEY:` is unchanged.
- The whole drill path keeps all of the above for any line, and a ghost line stays a ghost line. That path is `handleDetailed` with `drillAgent`, then `markHandled`. Its budget decision matches the bytes of the reply that goes on air.

Unit tests cover these cases:

- The Crew traffic row and the net log reason for a drill ghost line.
- A lost uplink and a lost downlink in drill mode.
- `drill: true` on `/api/key`, and no `drill` field when drill is off.

## How it is wired

`src/server.ts` reads `QSOLINK_DRILL` once, or takes the `drill` option, then:

- It wraps the agent with `drillAgent` and the result with `markHandled`.
- A lost or cut uplink gets the same marked ghost line. In drill mode it is also signed. With drill off it is the same unsigned line as before.

`src/gateway.ts` is unchanged. For the Kiro agent, `drillAgent` rebuilds the line it reads from the parsed request, so that line carries the marked MSG text or EMAIL subject and body, with its `PRI:` and `FMT:` modifiers.

The public demo does not set `QSOLINK_DRILL`. Drill mode is for a station that runs its own gateway during an exercise.

## Limits

- The CLI (`src/cli.ts`) does not read `QSOLINK_DRILL`. Drill mode applies to the server and the Vercel function.
- On the Kiro path, the agent stores and sends the text it reads. No code checks that it copied the mark into `store_message` or `send_email`. The direct agent is checked by the tests.
- A model squeeze or translation that fills the budget exactly is then cut by 9 bytes to fit the word.
- Drill mode marks traffic. It does not stop real traffic during an exercise. The operator still decides what to key.
