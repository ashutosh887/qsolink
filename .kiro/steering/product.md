---
inclusion: always
---
# Product

QSOLink is a gateway between amateur radio operators on HF (no internet, 300-baud packet) and internet data.

An operator sends one line in one of five templates:
`WX:<ZIP>`, `POS:<CALLSIGN>`, `EMAIL:<TO>:<SUBJECT>:<BODY>`, `MSG:<CALLSIGN>:<TEXT>`, `HFAsk:<QUESTION>`.

- The agent gets one turn and answers in one reply. A round trip takes minutes, so there is no follow-up.
- Replies must fit the per-mode byte budget (256 bytes at 300 baud by default). The budget is our setting, not a protocol limit.
- Every failure returns a "ghost" line that names the exact next line to key.
- The pitch is "when the internet is down". It is not a hobby email service.
- Modifiers `PRI:` and `FMT:ICS213` on MSG and EMAIL and the `LANG:` suffix are not templates. Drill mode (`QSOLINK_DRILL`), the Winlink B2F export and the after-action report are local-station features.
